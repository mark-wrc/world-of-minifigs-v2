import mongoose from "mongoose";
import InventoryCategory from "../models/inventoryCategory.model.js";
import GeneralInventory from "../models/generalInventory.model.js";
import { INVENTORY_CATEGORIES } from "../../shared/inventoryData.js";
import {
  listInventoryCategories,
  toCategoryValue,
} from "../utils/inventoryCategories.js";
import { handleError } from "../utils/commonUtils.js";

// General Inventory categories that admins add themselves (e.g. "Megafigs").
// The built-in categories can't be renamed or deleted. An admin-added one can
// be renamed at any time and deleted once no items are in it.

const MAX_LABEL = 40;

const badRequest = (res, status, message, description) =>
  res.status(status).json({ success: false, message, description });

// Clean the name typed by the admin. Returns { label } or { error }.
const readLabel = (raw) => {
  const label = String(raw ?? "")
    .replace(/\s+/g, " ")
    .trim();
  if (!label) {
    return {
      error: ["Category name is required", "Please type a category name."],
    };
  }
  if (label.length > MAX_LABEL) {
    return {
      error: [
        "Category name is too long",
        `Keep the name to ${MAX_LABEL} characters or fewer.`,
      ],
    };
  }
  if (!toCategoryValue(label)) {
    return {
      error: [
        "Invalid category name",
        "The name needs at least one letter or number.",
      ],
    };
  }
  return { label };
};

// Does the name clash with another category's current name, built-in or
// admin-added? Near-identical names ("Custom-Prints" / "Custom Prints") clash
// too. A renamed category's old name is free to use again. `excludeId` skips
// the category being renamed.
const findClash = (all, label, excludeId = null) => {
  const lower = label.toLowerCase();
  const value = toCategoryValue(label);
  return all.find(
    (c) =>
      String(c._id || "") !== String(excludeId || "-") &&
      (c.label.toLowerCase() === lower ||
        toCategoryValue(c.label) === value ||
        (c.builtIn && c.value === value)),
  );
};

// The stored value for a new category. A renamed category keeps its original
// value, so that one may be taken: then use "megafigs-2", "megafigs-3", ...
const freeCategoryValue = (all, label) => {
  const base = toCategoryValue(label);
  const taken = new Set(all.map((c) => c.value));
  let value = base;
  for (let n = 2; taken.has(value); n += 1) value = `${base}-${n}`;
  return value;
};

//------------------------------------------------ Get All ------------------------------------------
export const getInventoryCategories = async (req, res) => {
  try {
    const categories = await listInventoryCategories();
    const counts = await GeneralInventory.aggregate([
      {
        $group: {
          _id: "$category",
          count: { $sum: 1 },
          active: { $sum: { $cond: [{ $eq: ["$isActive", false] }, 0, 1] } },
        },
      },
    ]);
    const countOf = new Map(counts.map((c) => [c._id, c]));
    return res.status(200).json({
      success: true,
      categories: categories.map((c) => ({
        ...c,
        itemCount: countOf.get(c.value)?.count || 0,
        activeCount: countOf.get(c.value)?.active || 0,
      })),
    });
  } catch (error) {
    handleError(
      res,
      error,
      "Get inventory categories",
      "Failed to fetch categories",
    );
  }
};

//------------------------------------------------ Create ------------------------------------------
export const createInventoryCategory = async (req, res) => {
  try {
    const { label, error } = readLabel(req.body?.label);
    if (error) return badRequest(res, 400, ...error);

    const all = await listInventoryCategories();
    const clash = findClash(all, label);
    if (clash) {
      return badRequest(
        res,
        409,
        "Category already exists",
        `"${clash.label}" already exists. Use a different name.`,
      );
    }

    const category = await InventoryCategory.create({
      value: freeCategoryValue(all, label),
      label,
      createdBy: req.user._id,
    });

    return res.status(201).json({
      success: true,
      message: "Category added",
      description: `"${label}" is now a General Inventory tab and can be picked in add-ons.`,
      category: {
        _id: category._id,
        value: category.value,
        label: category.label,
        builtIn: false,
        itemCount: 0,
      },
    });
  } catch (error) {
    if (error?.code === 11000) {
      return badRequest(
        res,
        409,
        "Category already exists",
        "A category with this name already exists. Use a different name.",
      );
    }
    handleError(res, error, "Create inventory category", "Failed to add category");
  }
};

//------------------------------------------------ Rename ------------------------------------------
export const updateInventoryCategory = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return badRequest(
        res,
        404,
        "Category not found",
        "Built-in categories can't be renamed.",
      );
    }
    const category = await InventoryCategory.findById(id);
    if (!category) {
      return badRequest(
        res,
        404,
        "Category not found",
        "The requested category does not exist.",
      );
    }

    const { label, error } = readLabel(req.body?.label);
    if (error) return badRequest(res, 400, ...error);

    // Only the name changes; the stored value (and so every item) stays.
    const clash = findClash(
      await listInventoryCategories(),
      label,
      category._id,
    );
    if (clash) {
      return badRequest(
        res,
        409,
        "Category already exists",
        `"${clash.label}" already exists. Use a different name.`,
      );
    }

    category.label = label;
    category.updatedBy = req.user._id;
    await category.save();

    return res.status(200).json({
      success: true,
      message: "Category renamed",
      description: `The category is now called "${label}".`,
      category: {
        _id: category._id,
        value: category.value,
        label: category.label,
        builtIn: false,
      },
    });
  } catch (error) {
    if (error?.code === 11000) {
      return badRequest(
        res,
        409,
        "Category already exists",
        "A category with this name already exists. Use a different name.",
      );
    }
    handleError(res, error, "Update inventory category", "Failed to rename category");
  }
};

//------------------------------------------------ Delete ------------------------------------------
export const deleteInventoryCategory = async (req, res) => {
  try {
    const { id } = req.params;
    const category = mongoose.isValidObjectId(id)
      ? await InventoryCategory.findById(id)
      : null;
    if (!category) {
      return badRequest(
        res,
        404,
        "Category not found",
        "Built-in categories can't be deleted.",
      );
    }
    if (INVENTORY_CATEGORIES.includes(category.value)) {
      return badRequest(
        res,
        400,
        "Built-in category",
        "Built-in categories can't be deleted.",
      );
    }

    // Never leave items pointing at a category that no longer exists.
    const itemCount = await GeneralInventory.countDocuments({
      category: category.value,
    });
    if (itemCount > 0) {
      return badRequest(
        res,
        409,
        "Category still has items",
        `"${category.label}" has ${itemCount} item${itemCount === 1 ? "" : "s"}. Delete those items first.`,
      );
    }

    await category.deleteOne();
    return res.status(200).json({
      success: true,
      message: "Category deleted",
      description: `"${category.label}" has been removed.`,
    });
  } catch (error) {
    handleError(res, error, "Delete inventory category", "Failed to delete category");
  }
};
