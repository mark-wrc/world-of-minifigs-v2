import mongoose from "mongoose";
import { DISCOUNT_KINDS, MAX_CODE_LENGTH } from "../../shared/discountCodes.js";

// A discount code made in the website admin. Customers type it in the code box
// before checkout; the server works out the amount and passes it to Stripe or
// Square as a normal discount on that checkout.
// Uses are counted from the orders themselves (payment.discount.promotionCode),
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
    kind: {
      type: String,
      enum: Object.values(DISCOUNT_KINDS),
      required: true,
    },
    // Percent (1–100) or dollars, depending on `kind`.
    value: { type: Number, required: true, min: 0 },
    // Smallest items total (before shipping and tax) the code works on. 0 = none.
    minOrder: { type: Number, min: 0, default: 0 },
    // Last moment the code works (end of the chosen day). Empty = no end date.
    endsAt: { type: Date },
    // How many orders can use it. Empty = no limit.
    maxUses: { type: Number, min: 1 },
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
