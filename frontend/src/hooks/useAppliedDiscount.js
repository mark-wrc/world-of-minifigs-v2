import { useSelector } from "react-redux";
import { computeDiscountAmount } from "@shared/discountCodes";

/**
 * The discount code the customer applied, and what it takes off right now.
 * The amount follows the items as the customer changes quantities; checkout
 * works it out again on the server from the real items. `belowMinimum`: the
 * items dropped under the code's minimum order since it was applied.
 */
export const useAppliedDiscount = (itemsSubtotal) => {
  const discount = useSelector((state) => state.shipping.discount);
  const belowMinimum =
    !!discount && discount.minOrder > 0 && itemsSubtotal < discount.minOrder;
  const amount =
    discount && !belowMinimum
      ? computeDiscountAmount(discount, itemsSubtotal)
      : 0;
  return { discount, amount, belowMinimum };
};
