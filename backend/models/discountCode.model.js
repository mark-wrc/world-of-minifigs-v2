import mongoose from "mongoose";
import {
  DISCOUNT_KINDS,
  DISCOUNT_ORDER_TYPES,
  MAX_CODE_LENGTH,
} from "../../shared/discountCodes.js";

// A discount code made in the website admin. Customers type it in the cart
// (or on the dealer / wholesale order summary) before checkout; the server
// works out the amount and passes it to Stripe or Square as a discount.
// Uses are counted from the orders themselves (payment.discount.discountCodeId),
// so there is no counter here to get out of step.
const discountCodeSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      maxlength: MAX_CODE_LENGTH,
      match: /^[A-Z0-9-]+$/,
    },
    // Only admins see this, e.g. "BAMCON 2026 lottery prize".
    note: { type: String, trim: true, maxlength: 200 },
    kind: {
      type: String,
      enum: Object.values(DISCOUNT_KINDS),
      required: true,
    },
    // Percent (1–100) or dollars, depending on `kind`.
    value: { type: Number, required: true, min: 0 },
    // Smallest items total (before shipping and tax) the code works on.
    minOrder: { type: Number, min: 0, default: 0 },
    // Empty = every checkout.
    orderTypes: {
      type: [String],
      enum: DISCOUNT_ORDER_TYPES.map((t) => t.value),
      default: [],
    },
    startsAt: { type: Date },
    endsAt: { type: Date },
    // Empty = no limit.
    maxUses: { type: Number, min: 1 },
    oncePerCustomer: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true },
);

discountCodeSchema.index({ code: 1 }, { unique: true });
discountCodeSchema.index({ createdAt: -1 });

const DiscountCode = mongoose.model("DiscountCode", discountCodeSchema);

export default DiscountCode;
