import InventoryCategory from "../models/inventoryCategory.model.js";
import {
  INVENTORY_CATEGORIES,
  categoryLabel,
} from "../../shared/inventoryData.js";

// Every General Inventory category, built-in first (fixed order), then the
// ones admins added (oldest first): [{ value, label, builtIn, _id? }].
export const listInventoryCategories = async () => {
  const custom = await InventoryCategory.find()
    .sort({ createdAt: 1 })
    .select("value label")
    .lean();
  return [
    ...INVENTORY_CATEGORIES.map((value) => ({
      value,
      label: categoryLabel(value),
      builtIn: true,
    })),
    ...custom.map((c) => ({
      _id: c._id,
      value: c.value,
      label: c.label,
      builtIn: false,
    })),
  ];
};

// Is `value` a built-in or admin-added category?
export const isKnownInventoryCategory = async (value) => {
  if (!value || typeof value !== "string") return false;
  if (INVENTORY_CATEGORIES.includes(value)) return true;
  return Boolean(await InventoryCategory.exists({ value }));
};

// Display name for a category value (admin-added names can differ from the
// value after a rename).
export const inventoryCategoryLabel = async (value) => {
  if (!value) return "";
  if (INVENTORY_CATEGORIES.includes(value)) return categoryLabel(value);
  const custom = await InventoryCategory.findOne({ value })
    .select("label")
    .lean();
  return custom?.label || categoryLabel(value);
};

// "Custom Prints!" -> "custom-prints" (the stored value for a new category).
export const toCategoryValue = (label) =>
  String(label || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+/, "")
    .slice(0, 40)
    .replace(/-+$/, "");
