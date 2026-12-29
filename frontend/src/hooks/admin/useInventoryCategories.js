import { useMemo } from "react";
import { useGetInventoryCategoriesQuery } from "@/redux/api/adminApi";
import { INVENTORY_CATEGORY_OPTIONS } from "@shared/inventoryData";

// General Inventory categories for tabs and pickers: the built-in ones plus
// any an admin added (e.g. "Megafigs"). Shows the built-in list straight away
// and adds the admin-added ones once loaded.
// Each entry: { value, label, builtIn, _id?, itemCount?, activeCount? }.
// activeOnly: itemCount counts active items only (for the item pickers, which
// don't list inactive ones).
const useInventoryCategories = ({ activeOnly = false } = {}) => {
  const { data, isLoading, refetch } = useGetInventoryCategoriesQuery();

  const categories = useMemo(() => {
    if (!data?.categories?.length) {
      return INVENTORY_CATEGORY_OPTIONS.map((c) => ({ ...c, builtIn: true }));
    }
    return activeOnly
      ? data.categories.map((c) => ({ ...c, itemCount: c.activeCount }))
      : data.categories;
  }, [data, activeOnly]);

  return { categories, isLoading, refetch };
};

export default useInventoryCategories;
