import mongoose from "mongoose";
import DiscountCode from "../models/discountCode.model.js";
import {
  normalizePagination,
  paginateQuery,
  createPaginationResponse,
} from "../utils/pagination.js";
import { AUDIT_POPULATE } from "../utils/populateHelpers.js";
import {
  checkDiscountCode,
  countUses,
  countUsesFor,
} from "../services/discountCodeService.js";
import {
  DISCOUNT_KINDS,
  DISCOUNT_ORDER_TYPES,
  normalizeDiscountCode,
} from "../../shared/discountCodes.js";

const ORDER_TYPE_VALUES = DISCOUNT_ORDER_TYPES.map((t) => t.value);

const bad = (res, message, description, status = 400) =>
  res.status(status).json({ success: false, message, description });

const serverError = (res, what, error) => {
  console.error(`${what} error:`, error);
  return res.status(500).json({
    success: false,
    message: `Failed to ${what.toLowerCase()}`,
    description: "An unexpected error occurred. Please try again.",
  });
};

const toDate = (v) => {
  if (v === undefined) return undefined;
  if (v === null || v === "") return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? "invalid" : d;
};

// Checks the admin form and returns { fields } or { error: [message, description] }.
// `partial` (edit): only the fields sent are checked and changed.
const readForm = (body, { partial = false } = {}) => {
  const fields = {};
  const has = (k) => body[k] !== undefined;

  if (!partial || has("code")) {
    const code = normalizeDiscountCode(body.code);
    if (!code) {
      return { error: ["Code is required", "Use letters, numbers and dashes, e.g. SUMMER10."] };
    }
    fields.code = code;
  }

  if (!partial || has("kind")) {
    if (!Object.values(DISCOUNT_KINDS).includes(body.kind)) {
      return { error: ["Choose a discount type", "Percent off or dollar amount off."] };
    }
    fields.kind = body.kind;
  }

  if (!partial || has("value")) {
    const value = Number(body.value);
    if (!Number.isFinite(value) || value <= 0) {
      return { error: ["Enter the discount", "It must be more than 0."] };
    }
    fields.value = Math.round(value * 100) / 100;
  }

  if (has("note")) fields.note = String(body.note ?? "").trim().slice(0, 200);

  if (has("minOrder")) {
    const min = body.minOrder === "" || body.minOrder === null ? 0 : Number(body.minOrder);
    if (!Number.isFinite(min) || min < 0) {
      return { error: ["Check the minimum order", "Leave it empty for no minimum."] };
    }
    fields.minOrder = Math.round(min * 100) / 100;
  }

  if (has("maxUses")) {
    if (body.maxUses === "" || body.maxUses === null) fields.maxUses = null;
    else {
      const max = Number(body.maxUses);
      if (!Number.isInteger(max) || max < 1) {
        return { error: ["Check the number of uses", "A whole number, 1 or more. Leave it empty for no limit."] };
      }
      fields.maxUses = max;
    }
  }

  if (has("orderTypes")) {
    const list = Array.isArray(body.orderTypes) ? body.orderTypes : [];
    if (list.some((t) => !ORDER_TYPE_VALUES.includes(t))) {
      return { error: ["Check where the code works", "Shop, Dealer or Wholesale."] };
    }
    // All three ticked means the same as none: every checkout.
    fields.orderTypes = [...new Set(list)];
  }

  for (const k of ["startsAt", "endsAt"]) {
    const d = toDate(body[k]);
    if (d === "invalid") return { error: ["Check the dates", "One of the dates isn't a real date."] };
    if (d !== undefined) fields[k] = d;
  }

  if (has("oncePerCustomer")) fields.oncePerCustomer = body.oncePerCustomer === true;
  if (has("isActive")) fields.isActive = body.isActive !== false;

  return { fields };
};

// Rules that depend on more than one field, checked on the saved result.
const checkWhole = (doc) => {
  if (doc.kind === DISCOUNT_KINDS.PERCENT && doc.value > 100) {
    return ["Percent is too high", "A percent discount can't be more than 100%."];
  }
  if (doc.startsAt && doc.endsAt && new Date(doc.endsAt) <= new Date(doc.startsAt)) {
    return ["Check the dates", "The end date must be after the start date."];
  }
  return null;
};

const withUses = async (codes) => {
  const uses = await countUsesFor(codes.map((c) => c._id));
  return codes.map((c) => ({ ...c, uses: uses[String(c._id)] || 0 }));
};

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

//------------------------------------------------ Admin: list ------------------------------------------
export const getDiscountCodes = async (req, res) => {
  try {
    const { page, limit, search } = normalizePagination(req.query);
    const query = search
      ? {
          $or: [
            { code: new RegExp(escapeRegex(search), "i") },
            { note: new RegExp(escapeRegex(search), "i") },
          ],
        }
      : {};
    const result = await paginateQuery(DiscountCode, query, {
      page,
      limit,
      sort: { createdAt: -1 },
      populate: AUDIT_POPULATE,
    });
    result.data = await withUses(result.data);
    return res.status(200).json(createPaginationResponse(result, "discountCodes"));
  } catch (error) {
    return serverError(res, "Load discount codes", error);
  }
};

//------------------------------------------------ Admin: create ------------------------------------------
export const createDiscountCode = async (req, res) => {
  try {
    const { fields, error } = readForm(req.body || {});
    if (error) return bad(res, ...error);
    const problem = checkWhole(fields);
    if (problem) return bad(res, ...problem);

    if (await DiscountCode.exists({ code: fields.code })) {
      return bad(res, "Code already exists", `There is already a code called ${fields.code}.`, 409);
    }

    if (fields.maxUses === null) delete fields.maxUses;
    const discountCode = await DiscountCode.create({
      ...fields,
      createdBy: req.user._id,
    });
    return res.status(201).json({
      success: true,
      message: "Discount code created",
      discountCode,
    });
  } catch (error) {
    if (error?.code === 11000) {
      return bad(res, "Code already exists", "There is already a code with that name.", 409);
    }
    return serverError(res, "Create discount code", error);
  }
};

//------------------------------------------------ Admin: edit ------------------------------------------
export const updateDiscountCode = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) return bad(res, "Discount code not found", "", 404);
    const discountCode = await DiscountCode.findById(id);
    if (!discountCode) return bad(res, "Discount code not found", "", 404);

    const { fields, error } = readForm(req.body || {}, { partial: true });
    if (error) return bad(res, ...error);

    // Orders already paid with the code keep its name, so the name is fixed
    // once it has been used.
    if (fields.code && fields.code !== discountCode.code && (await countUses(id)) > 0) {
      return bad(
        res,
        "Code name can't change",
        `${discountCode.code} has already been used on orders. Turn it off and make a new code instead.`,
      );
    }
    if (fields.code && fields.code !== discountCode.code &&
        (await DiscountCode.exists({ code: fields.code, _id: { $ne: id } }))) {
      return bad(res, "Code already exists", `There is already a code called ${fields.code}.`, 409);
    }

    const next = { ...discountCode.toObject(), ...fields };
    const problem = checkWhole(next);
    if (problem) return bad(res, ...problem);

    for (const [k, v] of Object.entries(fields)) {
      discountCode[k] = v === null ? undefined : v;
    }
    discountCode.updatedBy = req.user._id;
    await discountCode.save();

    return res.status(200).json({
      success: true,
      message: "Discount code updated",
      discountCode,
    });
  } catch (error) {
    if (error?.code === 11000) {
      return bad(res, "Code already exists", "There is already a code with that name.", 409);
    }
    return serverError(res, "Update discount code", error);
  }
};

//------------------------------------------------ Admin: delete ------------------------------------------
// Only a code nobody has used. A used code stays, so its orders still point at
// it; turning it off stops new uses.
export const deleteDiscountCode = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) return bad(res, "Discount code not found", "", 404);
    const discountCode = await DiscountCode.findById(id);
    if (!discountCode) return bad(res, "Discount code not found", "", 404);

    const uses = await countUses(id);
    if (uses > 0) {
      return bad(
        res,
        "Code has been used",
        `${discountCode.code} is on ${uses} order${uses === 1 ? "" : "s"}, so it can't be deleted. Turn it off instead (Active switch).`,
        409,
      );
    }
    await discountCode.deleteOne();
    return res.status(200).json({ success: true, message: "Discount code deleted" });
  } catch (error) {
    return serverError(res, "Delete discount code", error);
  }
};

//------------------------------------------------ Customer: check a code ------------------------------------------
// The cart's "Apply" button. Answers whether the code works for this customer
// on this kind of order, and what it takes off `itemsSubtotal`. The amount is
// only a preview: checkout works it out again from the real items.
export const checkDiscountCodeForCustomer = async (req, res) => {
  try {
    const body = req.body || {};
    const orderType = ORDER_TYPE_VALUES.includes(body.orderType) ? body.orderType : "product";
    const itemsSubtotal = Math.max(0, Number(body.itemsSubtotal) || 0);

    const result = await checkDiscountCode({
      rawCode: body.code,
      orderType,
      userId: req.user._id,
      itemsSubtotal,
    });
    if (result.error) {
      return bad(res, result.error.message, result.error.description, result.error.status);
    }

    const { discountCode, amount, summary } = result;
    return res.status(200).json({
      success: true,
      discount: {
        code: discountCode.code,
        kind: discountCode.kind,
        value: discountCode.value,
        minOrder: discountCode.minOrder || 0,
        summary,
        amount,
      },
    });
  } catch (error) {
    return serverError(res, "Check discount code", error);
  }
};
