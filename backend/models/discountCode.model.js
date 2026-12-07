import mongoose from "mongoose";
import { DISCOUNT_KINDS, MAX_CODE_LENGTH } from "../../shared/discountCodes.js";

// A discount code made in the website admin. Customers type it in the code box
// before checkout; the server works out the amount and passes it to Stripe or
// Square as a normal discount on that checkout.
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
