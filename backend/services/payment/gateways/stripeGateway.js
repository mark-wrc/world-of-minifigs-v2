import Order from "../../../models/order.model.js";
import User from "../../../models/user.model.js";
import { getStripe } from "../../../utils/stripe.js";
import {
  extractShippingAddress,
  extractBillingDetails,
  extractSessionTotals,
  extractDiscountInfo,
} from "../../../utils/payment/index.js";
import { PAYMENT_GATEWAYS } from "../../../constants/orderConstants.js";
import { FRONTEND_URL, buildStripeSessionConfig } from "../paymentConfig.js";

const SESSION_EXPAND = [
  "invoice",
  "total_details.breakdown.discounts",
  "discounts.coupon",
  "discounts.promotion_code",
  "discounts.promotion_code.promotion.coupon",
];

const isConfigured = () => !!process.env.STRIPE_SECRET_KEY;

// Gateway-neutral line item → Stripe price_data line item
const toStripeLineItem = ({
  name,
  unitAmountCents,
  quantity,
  imageUrl,
  description,
  taxCode,
}) => ({
  price_data: {
    currency: "usd",
    product_data: {
      name,
      ...(description && { description }),
      ...(imageUrl && { images: [imageUrl] }),
      ...(taxCode && { tax_code: taxCode }),
    },
    unit_amount: unitAmountCents,
    tax_behavior: "exclusive",
  },
  quantity,
});

// ------------------------- Checkout --------------------------------

// Find existing Stripe customer or create one, caching the ID on the user
// Returns null if Stripe is unavailable (checkout falls back to customer_email)
const findOrCreateStripeCustomer = async (userId) => {
  const user = await User.findById(userId);
  if (!user) throw new Error("User not found");

  const stripe = getStripe();

  // 1 — Try existing cached customer
  if (user.stripeCustomerId) {
    try {
      await stripe.customers.retrieve(user.stripeCustomerId);
      return user.stripeCustomerId;
    } catch {
      // Customer was deleted in Stripe — fall through to recreate
    }
  }

  // 2 — Search by email to avoid duplicates if DB save previously failed
  const existing = await stripe.customers.list({ email: user.email, limit: 1 });
  if (existing.data.length > 0) {
    const existingId = existing.data[0].id;
    await User.findByIdAndUpdate(userId, { stripeCustomerId: existingId });
    return existingId;
  }

  // 3 — Create new customer
  const customer = await stripe.customers.create({
    email: user.email,
    name: `${user.firstName} ${user.lastName}`.trim(),
    metadata: { userId: userId.toString() },
    tax_exempt: user.isTaxExempt ? "exempt" : "none",
  });

  await User.findByIdAndUpdate(userId, { stripeCustomerId: customer.id });
  return customer.id;
};

// One Stripe coupon per website code and amount ("wom-SUMMER10-1250" is
// $12.50 off), reused by every checkout that comes to the same amount, so the
// Stripe dashboard doesn't fill up with one coupon per order. It only takes a
// fixed amount off; the website already worked the amount out.
const findOrCreateWebsiteCoupon = async ({ code, amountCents }) => {
  const stripe = getStripe();
  const id = `wom-${code}-${amountCents}`;
  try {
    return (await stripe.coupons.retrieve(id)).id;
  } catch (err) {
    if (err?.statusCode !== 404 && err?.code !== "resource_missing") throw err;
  }
  try {
    const coupon = await stripe.coupons.create({
      id,
      amount_off: amountCents,
      currency: "usd",
      duration: "once",
      name: code.slice(0, 40),
      metadata: { source: "website", code },
    });
    return coupon.id;
  } catch (err) {
    // Another checkout made the same coupon a moment ago.
    if (err?.code === "resource_already_exists") return id;
    throw err;
  }
};

const createCheckout = async ({
  lineItems,
  shippingCountry,
  metadata,
  userId,
  email,
  cancelUrl,
  chargeShipping = true,
  allowPromotions = true,
  returnPath = "/checkout/success",
  discount,
}) => {
  // Try to get/create a linked Stripe customer for tax exemption support
  // Falls back to customer_email if Stripe customer API is unavailable
  let customerParam = {};
  try {
    const stripeCustomerId = await findOrCreateStripeCustomer(userId);
    customerParam = { customer: stripeCustomerId };
  } catch (customerErr) {
    console.error(
      "Stripe customer lookup failed, falling back to customer_email:",
      customerErr.message,
    );
    customerParam = { customer_email: email };
  }

  const sessionConfig = buildStripeSessionConfig(shippingCountry, {
    chargeShipping,
    allowPromotions,
  });

  // A website discount code (Admin > Discount Codes) goes on as a fixed-amount
  // Stripe coupon. Stripe refuses a session that has both `discounts` and
  // `allow_promotion_codes`, so its own code box is off for this checkout.
  if (discount) {
    delete sessionConfig.allow_promotion_codes;
    sessionConfig.discounts = [
      { coupon: await findOrCreateWebsiteCoupon(discount) },
    ];
  }

  const session = await getStripe().checkout.sessions.create({
    ...sessionConfig,
    line_items: lineItems.map(toStripeLineItem),
    success_url: `${FRONTEND_URL}${returnPath}?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: cancelUrl,
    client_reference_id: userId.toString(),
    ...customerParam,
    payment_intent_data: {
      receipt_email: email,
    },
    metadata,
  });

  return { url: session.url, sessionRef: session.id };
};

// ------------------------- Paid Session --------------------------------

const retrieveSession = (sessionId) =>
  getStripe().checkout.sessions.retrieve(sessionId, { expand: SESSION_EXPAND });

// Stripe Checkout Session → normalized payment result
const normalizeSession = async (session) => {
  const shippingAddress = extractShippingAddress(session);
  const totals = extractSessionTotals(session);
  const paymentIntentId = session.payment_intent?.id || session.payment_intent;
  const invoiceNumber = session.invoice?.number;
  const invoiceUrl = session.invoice?.hosted_invoice_url || undefined;

  return {
    gateway: PAYMENT_GATEWAYS.STRIPE,
    sessionId: session.id,
    transactionId: paymentIntentId,
    receiptNumber: invoiceNumber,
    receiptUrl: invoiceUrl,
    userId: session.client_reference_id,
    email: totals.email,
    metadata: session.metadata || {},
    totals,
    discount: await extractDiscountInfo(session),
    shippingAddress,
    billing: extractBillingDetails(session, shippingAddress),
    // Stripe-named fields, still written so older readers keep working.
    legacyPaymentFields: {
      stripeSessionId: session.id,
      stripePaymentIntentId: paymentIntentId,
      stripeInvoiceNumber: invoiceNumber,
      invoiceUrl,
    },
  };
};

// Normalized payment result, or null while the session is unpaid.
const fetchPaidSession = async (sessionId) => {
  const session = await retrieveSession(sessionId);
  if (session.payment_status !== "paid") return null;
  return normalizeSession(session);
};

// Backfills invoice number / URL onto an order if Stripe hadn't finalized the
// invoice before the webhook fired. Mutates and returns the order.
const patchReceiptFields = async (order) => {
  const { payment } = order;
  if (payment.stripeInvoiceNumber || payment.invoiceUrl) return order;

  const session = await retrieveSession(
    payment.checkoutSessionId || payment.stripeSessionId,
  );
  const invoiceNumber = session.invoice?.number;
  const invoiceUrl = session.invoice?.hosted_invoice_url;
  if (invoiceNumber || invoiceUrl) {
    await Order.findByIdAndUpdate(order._id, {
      "payment.stripeInvoiceNumber": invoiceNumber,
      "payment.invoiceUrl": invoiceUrl || undefined,
      "payment.receiptNumber": invoiceNumber,
      "payment.receiptUrl": invoiceUrl || undefined,
    });
    payment.stripeInvoiceNumber = invoiceNumber;
    payment.invoiceUrl = invoiceUrl;
    payment.receiptNumber = invoiceNumber;
    payment.receiptUrl = invoiceUrl;
  }
  return order;
};

// ------------------------- Webhook --------------------------------

const verifyWebhook = (rawBody, headers) =>
  getStripe().webhooks.constructEvent(
    rawBody,
    headers["stripe-signature"],
    process.env.STRIPE_WEBHOOK_SECRET,
  );

// ------------------------- Refunds --------------------------------

// Stripe Refund → normalized refund
const normalizeRefund = (refund) => {
  const card = refund.destination_details?.card;
  return {
    id: refund.id,
    completed: refund.status === "succeeded",
    failed: refund.status === "failed" || refund.status === "canceled",
    amount: refund.amount / 100,
    transactionId: refund.payment_intent?.id || refund.payment_intent,
    arn:
      card?.reference_status === "available" && card?.reference
        ? card.reference
        : undefined,
  };
};

// `record` is an order or a shipment (both carry the same payment fields).
// Refunds the whole payment unless `amount` (dollars) asks for part of it.
// `idempotencyKey` defaults to one per record (the cancel refund); a partial
// refund passes its own, so a second refund on the same order isn't mistaken
// for a retry of the first.
const createRefund = async (record, { amount, idempotencyKey } = {}) => {
  const refund = await getStripe().refunds.create(
    {
      payment_intent:
        record.payment.transactionId || record.payment.stripePaymentIntentId,
      ...(amount != null && { amount: Math.round(amount * 100) }),
    },
    { idempotencyKey: idempotencyKey || `refund_${record._id}` },
  );
  return normalizeRefund(refund);
};

const fetchRefund = async (refundId) =>
  normalizeRefund(await getStripe().refunds.retrieve(refundId));

// Every refund made on a record's payment (newest first).
const listRefunds = async (record) => {
  const { data } = await getStripe().refunds.list({
    payment_intent:
      record.payment.transactionId || record.payment.stripePaymentIntentId,
    limit: 100,
  });
  return data.map(normalizeRefund);
};

export default {
  name: PAYMENT_GATEWAYS.STRIPE,
  isConfigured,
  createCheckout,
  retrieveSession,
  normalizeSession,
  fetchPaidSession,
  patchReceiptFields,
  verifyWebhook,
  normalizeRefund,
  createRefund,
  fetchRefund,
  listRefunds,
};
