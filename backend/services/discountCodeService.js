import mongoose from "mongoose";
import DiscountCode from "../models/discountCode.model.js";
import Order from "../models/order.model.js";
import { ORDER_STATUSES } from "../constants/orderConstants.js";
import {
  normalizeDiscountCode,
  computeDiscountAmount,
  describeDiscount,
  orderTypeLabel,
} from "../../shared/discountCodes.js";

// ------------------------- Uses ----------------------------

// Orders that used a code. Cancelled orders don't count, so cancelling gives
// the use back.
const usedByQuery = (codeId) => ({
  "payment.discount.discountCodeId": new mongoose.Types.ObjectId(String(codeId)),
  status: { $ne: ORDER_STATUSES.CANCELLED },
});

export const countUses = (codeId) => Order.countDocuments(usedByQuery(codeId));

// { [codeId]: uses } for a page of codes in the admin list.
export const countUsesFor = async (codeIds) => {
  if (!codeIds.length) return {};
  const rows = await Order.aggregate([
    {
      $match: {
        "payment.discount.discountCodeId": {
          $in: codeIds.map((id) => new mongoose.Types.ObjectId(String(id))),
        },
        status: { $ne: ORDER_STATUSES.CANCELLED },
      },
    },
    { $group: { _id: "$payment.discount.discountCodeId", uses: { $sum: 1 } } },
  ]);
  return Object.fromEntries(rows.map((r) => [String(r._id), r.uses]));
};

// ------------------------- Wrong-code guard ----------------------------

// A customer may get a code wrong 10 times in 15 minutes; after that every
// try is refused for a while, so codes can't be guessed by trying many.
const WRONG_LIMIT = 10;
const WRONG_WINDOW_MS = 15 * 60 * 1000;
const wrongTries = new Map(); // userId -> [timestamps]

const recentWrong = (userId) => {
  const now = Date.now();
  const list = (wrongTries.get(userId) || []).filter(
    (t) => now - t < WRONG_WINDOW_MS,
  );
  if (list.length) wrongTries.set(userId, list);
  else wrongTries.delete(userId);
  return list;
};

const noteWrong = (userId) => {
  wrongTries.set(userId, [...recentWrong(userId), Date.now()]);
};

// Test hook: forget wrong tries.
export const resetWrongTries = () => wrongTries.clear();

// ------------------------- Check a code ----------------------------

const refuse = (message, description, status = 400) => ({
  error: { status, message, description },
});

const money = (n) => `$${(Math.round(n * 100) / 100).toFixed(2)}`;

// Is `rawCode` usable by this customer on this checkout?
// Returns { discountCode, amount, summary } or { error }.
// `itemsSubtotal` is this checkout's items before shipping, insurance and tax.
export const checkDiscountCode = async ({
  rawCode,
  orderType,
  userId,
  itemsSubtotal,
}) => {
  const code = normalizeDiscountCode(rawCode);
  const userKey = String(userId);

  if (recentWrong(userKey).length >= WRONG_LIMIT) {
    return refuse(
      "Too many tries",
      "Please wait 15 minutes before trying another code.",
      429,
    );
  }

  const discountCode = code ? await DiscountCode.findOne({ code }).lean() : null;
  if (!discountCode || !discountCode.isActive) {
    noteWrong(userKey);
    return refuse(
      "Code not found",
      `"${code || String(rawCode ?? "").trim()}" isn't a discount code we know. Check the spelling and try again.`,
    );
  }

  const now = new Date();
  if (discountCode.startsAt && now < new Date(discountCode.startsAt)) {
    return refuse("Code not started yet", `${code} can't be used yet.`);
  }
  if (discountCode.endsAt && now > new Date(discountCode.endsAt)) {
    return refuse("Code has ended", `${code} has ended.`);
  }

  if (
    discountCode.orderTypes?.length &&
    !discountCode.orderTypes.includes(orderType)
  ) {
    return refuse(
      "Code not for this order",
      `${code} only works on ${discountCode.orderTypes.map(orderTypeLabel).join(" and ")} orders.`,
    );
  }

  if (discountCode.minOrder > 0 && itemsSubtotal < discountCode.minOrder) {
    return refuse(
      "Order too small for this code",
      `${code} needs ${money(discountCode.minOrder)} of items or more (before shipping and tax).`,
    );
  }

  if (discountCode.maxUses) {
    const uses = await countUses(discountCode._id);
    if (uses >= discountCode.maxUses) {
      return refuse("Code used up", `${code} has been used as many times as allowed.`);
    }
  }

  if (discountCode.oncePerCustomer) {
    const usedBefore = await Order.exists({
      ...usedByQuery(discountCode._id),
      userId,
    });
    if (usedBefore) {
      return refuse("Code already used", `You've already used ${code}.`);
    }
  }

  const amount = computeDiscountAmount(discountCode, itemsSubtotal);
  if (amount <= 0) {
    return refuse("Nothing to take off", `${code} doesn't lower this order.`);
  }

  return {
    discountCode,
    amount,
    summary: describeDiscount(discountCode),
  };
};

// What the draft keeps, so the order records the code exactly as it was
// applied even if an admin changes the code while the customer is paying.
export const toAppliedDiscount = ({ discountCode, amount }) => ({
  discountCodeId: String(discountCode._id),
  code: discountCode.code,
  kind: discountCode.kind,
  value: discountCode.value,
  amount,
});
