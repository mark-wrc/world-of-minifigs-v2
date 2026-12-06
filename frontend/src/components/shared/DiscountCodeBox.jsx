import React, { useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { setDiscount } from "@/redux/slices/shippingSlice";
import { useCheckDiscountCodeMutation } from "@/redux/api/paymentApi";
import { formatCurrency } from "@/utils/formatting";
import { useAppliedDiscount } from "@/hooks/useAppliedDiscount";
import {
  describeDiscount,
  normalizeDiscountCode,
  MAX_CODE_LENGTH,
} from "@shared/discountCodes";

/**
 * "Discount code" box shown with the other checkout options (cart, Buy Now,
 * dealer / wholesale order summary). Codes are made in Admin > Discount Codes.
 */
const DiscountCodeBox = ({
  orderType = "product",
  itemsSubtotal = 0,
  disabled = false,
  className = "",
}) => {
  const dispatch = useDispatch();
  const { isAuthenticated } = useSelector((state) => state.auth);
  const { discount, amount, belowMinimum } = useAppliedDiscount(
    orderType,
    itemsSubtotal,
  );
  const [text, setText] = useState("");
  const [problem, setProblem] = useState(null);
  const [checkCode, { isLoading }] = useCheckDiscountCodeMutation();

  const apply = async (e) => {
    e?.preventDefault();
    const code = normalizeDiscountCode(text);
    if (!code) return;
    setProblem(null);
    try {
      const res = await checkCode({ code, orderType, itemsSubtotal }).unwrap();
      const d = res.discount;
      dispatch(
        setDiscount({
          code: d.code,
          kind: d.kind,
          value: d.value,
          minOrder: d.minOrder || 0,
          orderType,
        }),
      );
      setText("");
    } catch (err) {
      setProblem(
        err?.data?.description ||
          err?.data?.message ||
          "That code couldn't be checked. Please try again.",
      );
    }
  };

  const remove = () => {
    dispatch(setDiscount(null));
    setProblem(null);
  };

  return (
    <div className={`space-y-2 ${className}`}>
      <p className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
        Discount code
      </p>

      {discount ? (
        <div className="flex items-start justify-between gap-3 rounded-md border border-dashed px-3 py-2">
          <div className="text-sm leading-snug">
            <p className="font-bold">
              {discount.code}{" "}
              <span className="font-medium text-muted-foreground">
                ({describeDiscount(discount)})
              </span>
            </p>
            {belowMinimum ? (
              <p className="text-xs font-medium text-destructive">
                Needs {formatCurrency(discount.minOrder)} of items or more.
              </p>
            ) : (
              <p className="text-xs font-medium text-success dark:text-accent">
                You save {formatCurrency(amount)} on this order.
              </p>
            )}
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={remove}
            disabled={disabled}
            className="h-7 px-2 shrink-0"
            aria-label={`Remove code ${discount.code}`}
          >
            <X className="size-4" />
            Remove
          </Button>
        </div>
      ) : isAuthenticated ? (
        <form onSubmit={apply} className="flex gap-2">
          <input
            type="text"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setProblem(null);
            }}
            maxLength={MAX_CODE_LENGTH + 10}
            placeholder="Enter code"
            aria-label="Discount code"
            autoComplete="off"
            disabled={disabled || isLoading}
            className="h-9 min-w-0 flex-1 rounded-md border bg-background px-3 text-sm uppercase placeholder:normal-case placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-foreground"
          />
          <Button
            type="submit"
            variant="outline"
            disabled={disabled || isLoading || !normalizeDiscountCode(text)}
            className="h-9 shrink-0"
          >
            {isLoading ? "Checking…" : "Apply"}
          </Button>
        </form>
      ) : (
        <p className="text-xs font-medium text-muted-foreground">
          Sign in to use a discount code.
        </p>
      )}

      {problem && !discount && (
        <p className="text-xs font-medium text-destructive" role="alert">
          {problem}
        </p>
      )}
    </div>
  );
};

export default DiscountCodeBox;
