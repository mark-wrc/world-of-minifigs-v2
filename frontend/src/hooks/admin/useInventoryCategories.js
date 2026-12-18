import { useMemo } from "react";
import { useGetInventoryCategoriesQuery } from "@/redux/api/adminApi";
import { INVENTORY_CATEGORY_OPTIONS } from "@shared/inventoryData";

// General Inventory categories for tabs and pickers: the built-in ones plus
// any an admin added (e.g. "Megafigs"). Shows the built-in list straight away
// and adds the admin-added ones once loaded.
// Each entry: { value, label, builtIn, _id?, itemCount? }.
const useInventoryCategories = () => {
  const { data, isLoading, refetch } = useGetInventoryCategoriesQuery();

  const categories = useMemo(
    () =>
      data?.categories?.length
        ? data.categories
        : INVENTORY_CATEGORY_OPTIONS.map((c) => ({ ...c, builtIn: true })),
    [data],
  );

  return { categories, isLoading, refetch };
};

export default useInventoryCategories;
