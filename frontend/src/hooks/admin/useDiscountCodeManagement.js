import { useEffect } from "react";
import { toast } from "sonner";
import {
  useGetDiscountCodesQuery,
  useCreateDiscountCodeMutation,
  useUpdateDiscountCodeMutation,
  useDeleteDiscountCodeMutation,
} from "@/redux/api/adminApi";
import { extractPaginatedData } from "@/utils/apiHelpers";
import useAdminCrud from "@/hooks/admin/useAdminCrud";
import {
  DISCOUNT_KINDS,
  normalizeDiscountCode,
} from "@shared/discountCodes";

const initialFormData = {
  code: "",
  kind: DISCOUNT_KINDS.PERCENT,
  value: "",
  minOrder: "",
  maxUses: "",
  endsAt: "",
  isActive: true,
};

const columns = [
  { key: "code", label: "Code" },
  { key: "discount", label: "Discount" },
  { key: "endsAt", label: "Ends" },
  { key: "uses", label: "Used" },
  { key: "isActive", label: "Status" },
  { key: "actions", label: "Actions" },
];

// Saved date → the date box's "YYYY-MM-DD" (in this computer's time zone).
const toDateInput = (value) => {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

// The code works until the end of the chosen day, in this computer's time zone.
const endOfDay = (value) =>
  value ? new Date(`${value}T23:59:59`).toISOString() : null;

const moneyText = (value) => String(value ?? "").replace(/[^0-9.]/g, "");

const useDiscountCodeManagement = () => {
  const [createDiscountCode, { isLoading: isCreating }] =
    useCreateDiscountCodeMutation();
  const [updateDiscountCode, { isLoading: isUpdating }] =
    useUpdateDiscountCodeMutation();
  const [deleteDiscountCode, { isLoading: isDeleting }] =
    useDeleteDiscountCodeMutation();

  const crud = useAdminCrud({
    initialFormData,
    createFn: createDiscountCode,
    updateFn: updateDiscountCode,
    deleteFn: deleteDiscountCode,
    entityName: "discount code",
  });

  const { data, isLoading: isLoadingCodes } = useGetDiscountCodesQuery({
    page: crud.page,
    limit: crud.limit,
    search: crud.search || undefined,
  });

  const {
    items: discountCodes,
    totalItems,
    totalPages,
  } = extractPaginatedData(data, "discountCodes");

  useEffect(() => {
    crud.setTotalItems(totalItems);
  }, [totalItems]);

  const isSubmitting = crud.isEditMode ? isUpdating : isCreating;

  const handleEdit = (item) => {
    crud.openEdit(item, {
      code: item.code || "",
      kind: item.kind || DISCOUNT_KINDS.PERCENT,
      value: item.value != null ? String(item.value) : "",
      minOrder: item.minOrder ? String(item.minOrder) : "",
      maxUses: item.maxUses ? String(item.maxUses) : "",
      endsAt: toDateInput(item.endsAt),
      isActive: item.isActive !== false,
    });
  };

  const handleSubmit = async () => {
    const f = crud.formData;
    const code = normalizeDiscountCode(f.code);
    if (!code) {
      toast.error("Code is required", {
        description: "Use letters, numbers and dashes, e.g. SUMMER10.",
      });
      return;
    }
    if (!(Number(f.value) > 0)) {
      toast.error("Enter the discount", { description: "It must be more than 0." });
      return;
    }

    await crud.submitForm({
      code,
      kind: f.kind,
      value: Number(f.value),
      minOrder: f.minOrder === "" ? 0 : Number(f.minOrder),
      maxUses: f.maxUses === "" ? null : Number(f.maxUses),
      endsAt: endOfDay(f.endsAt),
      isActive: f.isActive,
    });
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    crud.setFormData((prev) => ({
      ...prev,
      [name]:
        name === "value" || name === "minOrder"
          ? moneyText(value)
          : name === "code"
            ? value.toUpperCase()
            : value,
    }));
  };

  const handleValueChange = (field) => (value) => {
    crud.setFormData((prev) => ({ ...prev, [field]: value }));
  };

  return {
    ...crud,
    discountCodes,
    totalItems,
    totalPages,
    columns,
    isLoadingCodes,
    isSubmitting,
    isDeleting,
    handleEdit,
    handleSubmit,
    handleChange,
    handleValueChange,
  };
};

export default useDiscountCodeManagement;
