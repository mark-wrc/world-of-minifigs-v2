# Discount codes made in the website admin (proposal)

Branch `discount-codes-simple`. **Any admin can make a discount code on
worldofminifigs.com, and it works with both Stripe and Square.**

Why it's needed: today a code can only be made in the Stripe dashboard or the
Square dashboard, by someone with access, and a code that should work for every
customer has to be made twice (once in each). Square has no public API for its
checkout coupon codes, so a code that works with both payment methods has to be
applied by the website.

There are no new environment variables, no data migration and no new fields on
orders. Codes made in the Stripe or Square dashboard keep working as today.

## What admins see

**Admin > Discount Codes** (under Flash Sales). The list shows Code, Discount
(with the minimum, if any), Ends, Used ("3" or "3 of 25") and Status, with
Add / Edit / Delete. A code has:

| Field | Meaning |
|---|---|
| Code | What customers type. Saved in capitals, letters / numbers / dashes only ("save 10" → SAVE10). Must be unique. |
| Discount type + amount | Percent off (up to 100) or dollars off. |
| Minimum order | Items only, before shipping, insurance and tax. Empty = none. |
| Times it can be used | Empty = no limit. Cancelled orders give their use back. |
| End date | The code works until the end of that day (the admin's time zone). Empty = no end date. |
| Active | Off = the code stops working. |

- **Used** is counted from the orders (website-code orders with that code name,
  made since the code was made, not cancelled). Nothing is stored as a counter.
- A code orders have used **can't be renamed** (its uses are counted by name).
  Turn it off and make a new one instead.
- Editing or deleting a code never changes orders that already used it: the code
  and amount are saved on each order.

## What customers see

A **Discount code** box with **Apply** in the cart, on Buy Now, and in the
Dealer / Wholesale order summary.

- Good code: "SAVE10 (10% off). You save $5.00 on this order." with Remove. The
  saving follows the items as quantities change.
- Not usable: a plain reason under the box, e.g. "isn't a discount code we
  know", "… has ended", "… needs $40.00 of items or more", "… has been used as
  many times as allowed".
- If the items drop under the minimum after applying, the box says "Needs $40.00
  of items or more".
- Dealer / Wholesale summary: a "Discount (CODE)" line, and Total Amount is shown
  after the discount.
- Signed out: "Sign in to use a discount code." On the Stripe / Square page the
  discount is already applied.

## How it works

- **Amount** (`shared/discountCodes.js`, used by both sides): taken off the
  items only, never shipping, insurance or tax. It never takes the items below
  $0.50, so there is always something to charge.
- **Checkout** (`POST /payment/create-checkout-session`, new optional field
  `discountCode`): the server checks the code again (active, end date, minimum,
  uses) and works the amount out from the real items; the box only shows a
  preview. If the code doesn't fit, checkout is refused with the reason, before
  any payment page is made.
- **Stripe:** a standard fixed-amount coupon (`amount_off`, `duration: once`)
  passed as `discounts: [{ coupon }]`. Stripe still works out the tax. Stripe
  refuses `discounts` together with `allow_promotion_codes`, so its own code box
  is off for that one checkout. Coupons are reused per code and amount (id
  `wom-SAVE10-500` = $5.00 off), so Stripe doesn't get one coupon per order.
- **Square:** a standard order-level `FIXED_AMOUNT` discount, and Square's own
  coupon box is off for that checkout. The shipping fee is a service charge, so
  it isn't touched.
- **Order record:** the existing `payment.discount` fields Stripe codes already
  fill (`amount`, `couponName: "Discount code"`, `promotionCode`, `percentOff` or
  `amountOff`), saved on the checkout draft so the order records exactly what
  was applied. Receipts, emails, the admin order view and the Odoo sync already
  show these. `couponName: "Discount code"` is how website-code orders are told
  apart when counting uses.
- **Guessing:** after 10 wrong codes in 15 minutes a customer is refused for a
  while (kept in server memory, so a restart clears it).

Not changed: orders without a website code, the "Ship all now" shipping-only
checkout (no codes), refunds, cancel, backorders, the Odoo integration API.

## Things to know

- **Use limit under load:** two customers paying at the exact same moment for a
  code's last use could both get it. The limit is checked when checkout starts
  and counted from paid orders.
- **Wrong-code guard:** kept in server memory, so a restart clears it.

## Files

New: `shared/discountCodes.js`, `backend/models/discountCode.model.js`,
`backend/services/discountCodeService.js`,
`backend/controllers/discountCodeController.js`,
`frontend/src/pages/admin/DiscountCodeManagement.jsx`,
`frontend/src/hooks/admin/useDiscountCodeManagement.js`,
`frontend/src/components/shared/DiscountCodeBox.jsx`,
`frontend/src/hooks/useAppliedDiscount.js`.

Changed (small): `paymentController.js`, `stripeGateway.js`, `squareGateway.js`,
`paymentCore.js`, admin + payment routes, `CartView.jsx`, `ProductDetails.jsx`,
`DealerOrderSummary.jsx`, `useCheckout.js`, `shippingSlice.js`, `paymentApi.js`,
`adminApi.js`, `adminNavigation.js`, `routeConfig.js`.

## Testing done

The real `backend/app.js` against an in-memory MongoDB with **fake** Stripe and
Square (no real payment account used): **58/58 pass**. They cover:

- making, editing, renaming, turning off, deleting and re-making codes, and bad
  input (over 100%, $0, negative minimum, part uses, bad dates);
- the Apply check: unknown, turned off, ended, under the minimum, used up;
- Stripe and Square checkouts with and without a code, the coupon reused, the
  50-cent floor, shipping insurance;
- paid orders recording the code, with totals that add up;
- the use count (Stripe and Square orders count; a Stripe-dashboard code with the
  same name doesn't; a cancelled order gives its use back);
- the wrong-code guard.

Earlier suites still pass (refunds 39, backorders 35, review fixes 27).
`vite build` passes. I also clicked through a local copy: made a code in the
admin form, and used it on a product page (refused under the minimum, applied
above it, warning when the quantity dropped).

**Not tried:** a real Stripe test-mode or Square sandbox checkout. Please try one
before merging.
