import DiscountCode from "../models/discountCode.model.js";
import {
  normalizeDiscountCode,
  computeDiscountAmount,
  describeDiscount,
} from "../../shared/discountCodes.js";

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

// Is `rawCode` an active code, and what does it take off this checkout?
// Returns { discountCode, amount, summary } or { error }.
// `itemsSubtotal` is this checkout's items before shipping, insurance and tax.
export const checkDiscountCode = async ({ rawCode, userId, itemsSubtotal }) => {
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

  const amount = computeDiscountAmount(discountCode, itemsSubtotal);
  if (amount <= 0) {
    return refuse("Nothing to take off", `${code} doesn't lower this order.`);
  }

  return { discountCode, amount, summary: describeDiscount(discountCode) };
};

// What the checkout draft keeps, so the order records the code exactly as it
// was applied even if an admin changes the code while the customer is paying.
export const toAppliedDiscount = ({ discountCode, amount }) => ({
  code: discountCode.code,
  kind: discountCode.kind,
  value: discountCode.value,
  amount,
});
