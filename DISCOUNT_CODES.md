# Discount codes (proposal)

Branch `discount-codes`. Staff make discount codes in the website admin, and
customers type them in the cart before they pay.

Today, codes are made in the Stripe dashboard and typed on the Stripe payment
page (`allow_promotion_codes: true`). **That still works the same.** This adds
a second way that does not need Stripe:

1. **Admin > Discount Codes**: a new page to make, edit, turn off and delete
   codes.
2. **A "Discount code" box** where customers check out: the cart, Buy Now on a
   product page, and the Dealer / Wholesale order summary. The customer sees
   the saving before paying.
3. The order saves the code. The receipt, emails and admin order view already
   show `payment.discount`, so they show it with no changes.

There are no new environment variables and no data migration. Orders that don't
use a website code are not changed.

---

## 1. How staff use it

**Admin > Discount Codes** (new menu item under Flash Sales).

| Field | Meaning |
|---|---|
| Code | What customers type. Saved in capitals, letters / numbers / dashes only ("save 10" → SAVE10). Must be unique. |
| Note | Only admins see it, e.g. "BAMCON lottery prize". |
| Discount type + amount | Percent off (1–100) or dollars off. |
| Minimum order | Items only, before shipping, insurance and tax. Empty = none. |
| Times it can be used | Empty = no limit. Cancelled orders give their use back. |
| Works on | Shop, Dealer, Wholesale. None ticked = all. |
| Starts / Ends | Optional dates. The end date counts to the end of that day. |
| Once per customer | One use per customer account. |
| Active | Off = the code stops working. Orders that used it keep their discount. |

The list shows how many times each code was used (counted from the orders, not
the cancelled ones).

- A code that orders have used **can't be deleted**. Turn it off instead.
- A code that orders have used **can't be renamed** (old orders show the name).
  The amount and other settings can change; old orders keep what they got.

## 2. What the customer sees

- A **Discount code** box with an **Apply** button, under "Payment method".
- If the code is good: "SAVE10 (10% off). You save $5.00 on this order.",
  with a Remove button. The saving follows the items as quantities change.
- If not, a plain reason under the box, for example:
  "SAVE10 only works on Dealer orders.", "… has ended.", "… needs $100.00 of
  items or more", "You've already used …", "… has been used as many times as
  allowed."
- Dealer / Wholesale summary: a "Discount (CODE)" line, and Total Amount is
  shown after the discount.
- Not signed in: "Sign in to use a discount code." (checkout needs sign-in
  anyway).
- On the Stripe / Square page the discount is already applied. The gateway's
  own code box is hidden for that checkout, so two codes can't be used together.
  With no website code, the Stripe page is exactly as today.

## 3. How it works

**Amount.** `shared/discountCodes.js` (used by both backend and frontend):

- The discount is taken off the **items** only, never shipping, insurance or tax.
- It never takes the items below **$0.50**, so there is always something to
  charge the card. Example: a $500 code on a $20 order takes $19.50.

**Checkout** (`POST /api/v1/payment/create-checkout-session`, new optional
field `discountCode`):

1. The server checks the code again against the **real** items. The cart's
   amount is only a preview.
2. If the code doesn't fit, checkout is refused with the same plain reason, and
   no payment page is made.
3. The applied code is saved on the OrderDraft (`fulfillment.discount`), so the
   order records it exactly as applied, even if staff edit the code while the
   customer is paying.
4. **Stripe:** a fixed-amount coupon (`amount_off`, `duration: once`), passed as
   `discounts: [{ coupon }]`. Stripe refuses `discounts` together with
   `allow_promotion_codes`, so that key is removed only for this checkout.
   Coupons are reused per code and amount (id `wom-SAVE10-500` = $5.00 off), so
   the Stripe dashboard doesn't get one coupon per order. You will see these
   `wom-…` coupons in Stripe.
5. **Square:** an order-level `FIXED_AMOUNT` discount, and `enableCoupon: false`
   for this checkout. The shipping fee is a service charge, so it is not touched.
   Square's `toDiscount` / totals code already handles discounts.

**Order record.** `payment.discount` gets the same fields Stripe codes already
fill (`amount`, `couponName: "Discount code"`, `promotionCode: "SAVE10"`,
`percentOff` or `amountOff`), plus two new optional fields:

- `discountCodeId`: links the order to the code, used to count uses (new
  sparse index).
- `source: "website"`.

**Checking a code** (Apply button): `POST /api/v1/payment/discount-code/check`
(signed in), `{ code, orderType, itemsSubtotal }`. After **10 wrong codes in 15
minutes**, a customer is refused for a while, so codes can't be guessed.

**Not changed:**

- The "Ship all now" shipping-only checkout (still no codes).
- Refunds, cancel, backorders.
- The Odoo integration API. Integration order reads already include
  `payment.discount`.

## 4. Files

New:
- `shared/discountCodes.js`: amount rules shared by both sides.
- `backend/models/discountCode.model.js`
- `backend/services/discountCodeService.js`: check a code, count uses,
  wrong-code guard.
- `backend/controllers/discountCodeController.js`: admin list / create / edit /
  delete, and the customer check.
- `frontend/src/pages/admin/DiscountCodeManagement.jsx`, plus
  `hooks/admin/useDiscountCodeManagement.js`.
- `frontend/src/components/shared/DiscountCodeBox.jsx`, plus
  `hooks/useAppliedDiscount.js`.

Changed (small):
- `paymentController.js`: check the code, pass it to the gateway.
- `stripeGateway.js`, `squareGateway.js`: apply the discount.
- `paymentCore.js`: record it on the order.
- `order.model.js`: 2 fields and 1 index.
- Routes: admin + payment.
- `CartView.jsx`, `ProductDetails.jsx`, `DealerOrderSummary.jsx`: the box.
- `useCheckout.js`: send the code.
- `shippingSlice.js`, `paymentApi.js`, `adminApi.js`, `adminNavigation.js`,
  `routeConfig.js`.

## 5. Testing done

These tests ran the real `backend/app.js` against an in-memory MongoDB, with
**fake** Stripe and Square, so no real payment account was used:

- **Discount codes: 43/43 pass.** They cover:
  - the admin rules;
  - every refusal reason;
  - a Stripe checkout (coupon made, coupon reused, Stripe code box off);
  - a Stripe checkout with no code (unchanged);
  - a paid Stripe order recording the code, with totals that add up;
  - a Square checkout and paid order;
  - once per customer, the use limit, and a cancelled order giving its use
    back;
  - renaming and deleting a used code;
  - the wrong-code guard.
- **Earlier suites still pass:** refunds 39/39, backorders 35/35, review fixes
  27/27.
- **Frontend:** `vite build` passes and eslint is clean on the new files. I
  clicked through the admin page (made a code), the product page box and the
  cart box on a local copy.
- **Not tried:** a real Stripe or Square checkout. **Please try one in Stripe
  test mode / Square sandbox before merging.**

## 6. Things to know

- **Use limit under load.** Two customers paying at the same moment for a
  1-use code could both get it. The limit is checked when checkout starts and
  counted from paid orders.
- **Wrong-code guard.** The count is kept in server memory, so a restart
  clears it.
- **Code box warning.** If the items drop under a code's minimum, the box warns
  and checkout gives the reason. The customer removes the code or adds items.
- **Odoo.** Brendyn's Odoo sync brings the discount in as its own order line
  ("Discount code SAVE10", minus the amount). Nothing is needed on the website
  for that.
