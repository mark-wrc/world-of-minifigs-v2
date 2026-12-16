# Order PDF: items sorted by bin location

## What changes

In Order Management, **Export** makes the order PDF (and the shipment PDF, which uses the same code).
For dealer and wholesale orders, each add-on section (for example "Heads Upgrade") lists its items.
Today they come out in the order they were saved on the order.

With this change, the items in each add-on section are listed **by bin location**, so the picker can walk the bins in order:

- Bins are sorted the way people read them: `A3-2`, `A3-12`, `A10-1`, `B1` (so `A10` comes after `A3`, not before it). Capital and small letters count as the same.
- Items with the same bin are listed by name.
- Items with no bin go at the end of their section.
- Each item keeps its own picture, flash-sale "% OFF" tag and crossed-out price.

The sections themselves stay in the same order. Bundles, torso bags and extra bags are not changed. Product (non-dealer) orders are not changed, because their items have no bin.

## What does NOT change

- Nothing in the database. The saved order, its `subItems` order and the line keys (`a<i>s<j>`) used by backorders and refunds stay exactly as they are. Only the rows in the PDF are put in a different order.
- No backend change, no new packages, no change to the order view on screen.

## The code

One file: `frontend/src/utils/exportOrderPdf.js`.

- New helper `subItemsByBin(subItems)` returns `[{ sub, si }]` in picking order (`si` = the item's index on the order).
- The add-on table uses those rows. Pictures and flash-sale tags are looked up by the item's original index, then placed on its new row.

## How it was tested

- The sort on its own, with mixed bins (`A10-1`, `A3-12`, `a3-2`, ` A3-2 `, `B1`, empty, missing). Order came out `a3-2`, `A3-2`, `A3-12`, `A3-12`, `A10-1`, `B1`, then the two with no bin.
- A real PDF from the local dev server with a made-up dealer order (2 add-ons, items saved out of bin order, one flash-sale item, placeholder pictures labelled with each bin). Checked that every row's picture matched its bin and the sale tag stayed on the right item.
- `eslint` on the file: no problems.
