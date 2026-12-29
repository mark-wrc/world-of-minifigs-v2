# General Inventory: categories admins can add

Admins can add their own General Inventory categories (for example
"Megafigs", "Custom Prints", "Custom Creations", "Custom Sets"). Each new
category gets its own General Inventory tab, and its items can be picked when
making a dealer/wholesale add-on card or a flash sale, exactly like the
existing categories.

This is what lets us post new kinds of items to new add-on cards. The cards
themselves are made in Admin > Dealer Add-ons as today, and "Display on"
(Dealer / Wholesale / Both) already decides who sees each card.

## What admins see

- **General Inventory** has a new **Manage Categories** button in the page
  header, next to "Add Inventory". It opens a small window that lists every category:
  - the 8 existing categories, marked "Built-in" (they can't be renamed or
    deleted, so nothing about them changes);
  - categories added by an admin, with their item count, a rename button and a
    delete button.
- Type a name and press **Add**: the new category opens straight away.
  Items are added to it with "Add Inventory" while on that tab, the same way
  as every other tab.
- **Rename** changes the tab name only. Items stay in the category.
- **Delete** asks for confirmation in the standard delete dialog. It only works
  when the category has no items (otherwise a message says how many are left),
  so items never end up in a category that no longer exists.
- The new tabs also appear in the item picker of **Dealer Add-ons** and
  **Flash Sales**.
- **Where added categories show:** the 8 built-in tabs stay exactly as
  they are. Added categories sit under a **More** tab at the end of the row
  (it only appears once a category has been added). More opens a
  drop-down menu of the added categories with their item counts, and a search
  box once there are more than 8, so it stays tidy even with 50. When one is
  picked, the More tab shows its name (e.g. "Megafigs"), is underlined as the
  active tab, and the menu ticks it. This is the
  same on General Inventory, the add-on item picker and the flash sale item
  picker. On General Inventory the tab row wraps onto a second line if the
  window is very narrow. The two item pickers always keep one line: built-in
  tabs that don't fit move to the top of the More menu. They list active items
  only, and their item counts leave out inactive items.

Dealers, wholesalers and customers see no change: they see the add-on cards
admins make, as today.

## How it works

- New collection `inventorycategories` (`backend/models/inventoryCategory.model.js`):
  `{ value, label }`. `value` is made from the name ("Custom Prints" ->
  `custom-prints`), is what items store in `GeneralInventory.category`, and
  never changes; `label` is the name shown and can be renamed. After a rename
  the old name can be used again: the new category gets the next free value
  (`megafigs-2`).
- The 8 built-in categories stay in `shared/inventoryData.js` unchanged.
- `GeneralInventory.category` no longer has a fixed list in the model; the
  controller checks it instead (built-in or added). Every existing item keeps
  its category. **No data change is needed.**
- Admin routes (admin login required, same as the rest of `/api/v1/admin`):
  - `GET /admin/inventory-categories`: all categories with item counts.
  - `POST /admin/inventory-categories` `{ label }`: add. Refuses an empty
    name, a name over 40 characters, and a name that matches another category
    (any capitals, built-in included).
  - `PUT /admin/inventory-categories/:id` `{ label }`: rename an added one.
  - `DELETE /admin/inventory-categories/:id`: delete an added one with no items.
- Added categories behave like the non-minifig categories (Accessories,
  Animals, ...): no collection is required, and bags show "pcs/bag".

## Files

Backend
- `backend/models/inventoryCategory.model.js` (new): the added categories.
- `backend/utils/inventoryCategories.js` (new): list / check / name helpers.
- `backend/controllers/inventoryCategoryController.js` (new): the 4 routes.
- `backend/routes/adminRoutes.js`: the 4 routes.
- `backend/models/generalInventory.model.js`: `category` no longer limited to
  the fixed list (checked in the controller).
- `backend/controllers/generalInventoryController.js`: add, update and the tab
  filter accept added categories; the "already exists in the X tab" message
  uses the category's current name.

Frontend
- `frontend/src/components/admin/inventory/ManageInventoryCategoriesDialog.jsx`
  (new): the Categories window.
- `frontend/src/components/admin/inventory/CategoryTabs.jsx` (new): the
  built-in tabs plus the "More" tab and its list, used in all three places.
- `frontend/src/hooks/admin/useInventoryCategories.js` (new): the category
  list for tabs and pickers (shows the built-in ones straight away).
- `frontend/src/redux/api/adminApi.js`: the 4 routes.
- `frontend/src/pages/admin/GeneralInventoryManagement.jsx`,
  `hooks/admin/useGeneralInventoryManagement.js`: the category tabs and the
  Manage Categories button.
- `frontend/src/pages/admin/dealer/DealerAddonManagement.jsx`,
  `hooks/admin/useDealerAddonManagement.js`,
  `frontend/src/pages/admin/FlashSaleManagement.jsx`,
  `hooks/admin/useFlashSaleManagement.js`: the category tabs in the item pickers.

## Testing

- Automated test against the real backend (`app.js`) and a throwaway
  in-memory database: 39 of 39 pass. It covers the list, adding (and every
  refused name), adding items to a new category, its tab, a wholesale-only
  add-on card made from those items (wholesalers see it, dealers don't),
  renaming (items stay), moving an item, deleting (refused while it has items),
  built-in categories untouched, and customers/dealers not allowed.
- Clicked through a local copy loaded with a read-only copy of the live
  catalogue and staff lists: Categories window, adding "Megafigs", the More
  tab on General Inventory and in the add-on item picker, and 50 added
  categories at once (the list scrolls; the search finds "Megafigs").
- `vite build` passes. `eslint` reports nothing new (the new files are clean;
  the touched files have the same messages as on main).
