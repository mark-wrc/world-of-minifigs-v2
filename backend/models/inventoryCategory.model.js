import mongoose from "mongoose";

// General Inventory categories added by admins (e.g. "Megafigs"). The built-in
// categories stay in shared/inventoryData.js; these sit alongside them.
// `value` is what items store in GeneralInventory.category and never changes,
// so renaming a category (label) never touches its items.
const inventoryCategorySchema = new mongoose.Schema(
  {
    value: {
      type: String,
      required: true,
      trim: true,
    },
    label: {
      type: String,
      required: true,
      trim: true,
      maxlength: [40, "Category name can be at most 40 characters"],
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
  },
  {
    timestamps: true,
  },
);

// Indexes
inventoryCategorySchema.index({ value: 1 }, { unique: true });
inventoryCategorySchema.index(
  { label: 1 },
  {
    unique: true,
    collation: { locale: "en", strength: 2 }, // case-insensitive
  },
);
inventoryCategorySchema.index({ createdAt: 1 });

const InventoryCategory = mongoose.model(
  "InventoryCategory",
  inventoryCategorySchema,
);

export default InventoryCategory;
