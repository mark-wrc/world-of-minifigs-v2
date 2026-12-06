import { useCallback } from "react";
import { useSelector } from "react-redux";
import { toast } from "sonner";
import { useCreateCheckoutSessionMutation } from "@/redux/api/paymentApi";
import { usePaymentGateway } from "@/hooks/usePaymentGateway";
import { useShippingPlan } from "@/hooks/useShippingPlan";
import { handleApiError } from "@/utils/apiHelpers";

/**
 * Shared hook for triggering a hosted checkout redirect (Stripe or Square).
 * Used by product (cart + Buy Now) and dealer flows.
 */
export const useCheckout = () => {
  const { isAuthenticated } = useSelector((state) => state.auth);
  const shippingCountry = useSelector((state) => state.shipping.country);
  const { gateway } = usePaymentGateway();
  const { checkoutFields } = useShippingPlan();
  const { shippingMode, shippingInsurance } = checkoutFields;
  // Discount code applied in the cart / order summary, if it was applied for
  // this kind of order (Shop, Dealer or Wholesale).
  const discount = useSelector((state) => state.shipping.discount);
  const [createCheckoutSession, { isLoading: isCheckoutLoading }] =
    useCreateCheckoutSessionMutation();

  const checkout = useCallback(
    async (payload = {}) => {
      if (!isAuthenticated) {
        toast.error("Please sign in to checkout", {
          description: "You need to be signed in to complete your purchase",
        });
        return;
      }

      try {
        const orderType = payload.orderType || "product";
        const res = await createCheckoutSession({
          shippingCountry,
          gateway,
          shippingMode,
          // Dealer / wholesale payloads override this with their own choice.
          shippingInsurance,
          ...(discount?.orderType === orderType && {
            discountCode: discount.code,
          }),
          ...payload,
        }).unwrap();
        if (res?.url) {
          window.location.href = res.url;
        } else {
          handleApiError(
            null,
            "Checkout failed",
            "Could not start checkout, please try again",
          );
        }
      } catch (err) {
        handleApiError(err, "Checkout failed", "Please try again");
      }
    },
    [
      isAuthenticated,
      shippingCountry,
      gateway,
      shippingMode,
      shippingInsurance,
      discount,
      createCheckoutSession,
    ],
  );

  return { checkout, isCheckoutLoading, isAuthenticated };
};
