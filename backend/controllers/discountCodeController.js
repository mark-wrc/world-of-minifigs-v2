import mongoose from "mongoose";
import DiscountCode from "../models/discountCode.model.js";
import {
  normalizePagination,
  paginateQuery,
  createPaginationResponse,
} from "../utils/pagination.js";
import { AUDIT_POPULATE } from "../utils/populateHelpers.js";
import { checkDiscountCode } from "../services/discountCodeService.js";
import {
  DISCOUNT_KINDS,
  normalizeDiscountCode,
} from "../../shared/discountCodes.js";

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

  if (has("isActive")) fields.isActive = body.isActive !== false;

  return { fields };
};

const checkPercent = (doc) =>
  doc.kind === DISCOUNT_KINDS.PERCENT && doc.value > 100
    ? ["Percent is too high", "A percent discount can't be more than 100%."]
    : null;

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

//------------------------------------------------ Admin: list ------------------------------------------
export const getDiscountCodes = async (req, res) => {
  try {
    const { page, limit, search } = normalizePagination(req.query);
    const query = search ? { code: new RegExp(escapeRegex(search), "i") } : {};
    const result = await paginateQuery(DiscountCode, query, {
      page,
      limit,
      sort: { createdAt: -1 },
      populate: AUDIT_POPULATE,
    });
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
    const problem = checkPercent(fields);
    if (problem) return bad(res, ...problem);

    if (await DiscountCode.exists({ code: fields.code })) {
      return bad(res, "Code already exists", `There is already a code called ${fields.code}.`, 409);
    }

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
// Orders that already used a code keep the name and amount they were charged;
// an edit only changes what later checkouts get.
export const updateDiscountCode = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) return bad(res, "Discount code not found", "", 404);
    const discountCode = await DiscountCode.findById(id);
    if (!discountCode) return bad(res, "Discount code not found", "", 404);

    const { fields, error } = readForm(req.body || {}, { partial: true });
    if (error) return bad(res, ...error);

    if (fields.code && fields.code !== discountCode.code &&
        (await DiscountCode.exists({ code: fields.code, _id: { $ne: id } }))) {
      return bad(res, "Code already exists", `There is already a code called ${fields.code}.`, 409);
    }

    const problem = checkPercent({ ...discountCode.toObject(), ...fields });
    if (problem) return bad(res, ...problem);

    Object.assign(discountCode, fields, { updatedBy: req.user._id });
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
// Orders that used the code keep its name and amount (they are saved on the order).
export const deleteDiscountCode = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) return bad(res, "Discount code not found", "", 404);
    const discountCode = await DiscountCode.findByIdAndDelete(id);
    if (!discountCode) return bad(res, "Discount code not found", "", 404);
    return res.status(200).json({ success: true, message: "Discount code deleted" });
  } catch (error) {
    return serverError(res, "Delete discount code", error);
  }
};

//------------------------------------------------ Customer: check a code ------------------------------------------
// The code box's "Apply" button: does this code work, and what does it take off
// `itemsSubtotal`? Only a preview: checkout works it out again from the real items.
export const checkDiscountCodeForCustomer = async (req, res) => {
  try {
    const body = req.body || {};
    const itemsSubtotal = Math.max(0, Number(body.itemsSubtotal) || 0);

    const result = await checkDiscountCode({
      rawCode: body.code,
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
        summary,
        amount,
      },
    });
  } catch (error) {
    return serverError(res, "Check discount code", error);
  }
};
