// Discount codes made in the website admin (Admin > Discount Codes).
// Shared by the backend (the real amount at checkout) and the frontend (the
// preview next to the code box), so both always work the amount out the same way.

export const DISCOUNT_KINDS = {
  PERCENT: "percent",
  AMOUNT: "amount",
};

// Card payments need something left to charge: a code never takes the items
// below this, even when it is worth more than the order.
export const MIN_ITEMS_CHARGE = 0.5;

export const MAX_CODE_LENGTH = 30;

// How an order records a website code (payment.discount.couponName), so these
// orders can be told apart from Stripe / Square dashboard codes.
export const WEBSITE_CODE_LABEL = "Discount code";

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

// What the customer typed → the stored form: capitals, letters, digits and
// dashes only ("summer 10" → "SUMMER10").
export const normalizeDiscountCode = (code) =>
  String(code ?? "")
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, "")
    .slice(0, MAX_CODE_LENGTH);

// "10% off" / "$25.00 off".
export const describeDiscount = ({ kind, value } = {}) =>
  kind === DISCOUNT_KINDS.PERCENT
    ? `${Number(value) || 0}% off`
    : `$${round2(value).toFixed(2)} off`;

// Dollars a code takes off this checkout's items (before shipping, insurance
// and tax). Never more than the items, less MIN_ITEMS_CHARGE.
export const computeDiscountAmount = (rule, itemsSubtotal) => {
  const subtotal = round2(itemsSubtotal);
  if (!rule || subtotal <= MIN_ITEMS_CHARGE) return 0;
  const value = Number(rule.value) || 0;
  const raw =
    rule.kind === DISCOUNT_KINDS.PERCENT
      ? (subtotal * Math.min(100, Math.max(0, value))) / 100
      : Math.max(0, value);
  return round2(Math.min(raw, subtotal - MIN_ITEMS_CHARGE));
};
