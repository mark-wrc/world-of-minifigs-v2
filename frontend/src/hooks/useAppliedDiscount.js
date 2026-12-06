import { useSelector } from "react-redux";
import { computeDiscountAmount } from "@shared/discountCodes";

/**
 * The discount code applied for this kind of order, and what it takes off
 * right now. The amount follows the items as the customer changes quantities;
 * checkout works it out again on the server from the real items.
 * `orderType`: "product" (cart / Buy Now), "dealer" or "wholesale".
 */
export const useAppliedDiscount = (orderType, itemsSubtotal) => {
  const stored = useSelector((state) => state.shipping.discount);
  const discount = stored?.orderType === orderType ? stored : null;
  const belowMinimum =
    !!discount && discount.minOrder > 0 && itemsSubtotal < discount.minOrder;
  const amount =
    discount && !belowMinimum
      ? computeDiscountAmount(discount, itemsSubtotal)
      : 0;
  return { discount, amount, belowMinimum };
};
