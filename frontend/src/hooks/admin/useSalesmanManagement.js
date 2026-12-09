import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  useGetSalesmenQuery,
  useGetSalesmanCandidatesQuery,
  useAddSalesmanMutation,
  useUpdateSalesmanMutation,
} from "@/redux/api/adminApi";
import { handleApiError, handleApiSuccess } from "@/utils/apiHelpers";
import useAdminCrud from "@/hooks/admin/useAdminCrud";

// Salesmen: WOM accounts that invite new people. Invites count once the
// person verifies their email; sales are what those people paid (shipping
// and tax included, minus refunds).

export const columns = [
  { key: "salesman", label: "Salesman" },
  { key: "code", label: "Invite Link" },
  { key: "invites", label: "Verified Invites" },
  { key: "pending", label: "Pending" },
  { key: "sales", label: "Sales" },
  { key: "active", label: "Active" },
  { key: "since", label: "Added On" },
  { key: "actions", label: "Actions" },
];

export const RANGE_OPTIONS = [
  { value: "all", label: "All time" },
  { value: "this-month", label: "This month" },
  { value: "last-month", label: "Last month" },
  { value: "this-year", label: "This year" },
  { value: "custom", label: "Custom dates" },
];

export const SORT_OPTIONS = [
  { value: "invites", label: "Most invites" },
  { value: "sales", label: "Most sales" },
];

// yyyy-mm-dd in local time, for the API and date inputs.
const ymd = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const rangeDates = (range, custom) => {
  const now = new Date();
  switch (range) {
    case "this-month":
      return { from: ymd(new Date(now.getFullYear(), now.getMonth(), 1)), to: ymd(now) };
    case "last-month":
      return {
        from: ymd(new Date(now.getFullYear(), now.getMonth() - 1, 1)),
        to: ymd(new Date(now.getFullYear(), now.getMonth(), 0)),
      };
    case "this-year":
      return { from: ymd(new Date(now.getFullYear(), 0, 1)), to: ymd(now) };
    case "custom":
      return { from: custom.from || undefined, to: custom.to || undefined };
    default:
      return {};
  }
};

export const inviteLink = (code) =>
  `${window.location.origin}/?ref=${encodeURIComponent(code || "")}`;

const INITIAL_FORM = { userId: "", userLabel: "", code: "", notes: "" };

const suggestCode = (name) => {
  const base =
    String(name || "")
      .split(/s+/)[0]
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "")
      .slice(0, 10) || "WOM";
  return `${base}${Math.floor(1000 + Math.random() * 9000)}`;
};

const useSalesmanManagement = () => {
  const [range, setRange] = useState("all");
  const [custom, setCustom] = useState({ from: "", to: "" });
  const [sortBy, setSortBy] = useState("invites");
  const [viewing, setViewing] = useState(null);
  const dates = useMemo(() => rangeDates(range, custom), [range, custom]);

  const [addSalesman, { isLoading: isAdding }] = useAddSalesmanMutation();
  const [updateSalesman, { isLoading: isUpdating }] = useUpdateSalesmanMutation();

  const crud = useAdminCrud({
    initialFormData: INITIAL_FORM,
    createFn: addSalesman,
    updateFn: updateSalesman,
    deleteFn: null,
    entityName: "salesman",
  });

  const { data, isLoading: isLoadingSalesmen } = useGetSalesmenQuery(dates);

  // Add picker: search accounts (after a short pause in typing).
  const [userSearch, setUserSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(userSearch.trim()), 300);
    return () => clearTimeout(t);
  }, [userSearch]);
  const { data: candidatesData, isFetching: isSearchingUsers } =
    useGetSalesmanCandidatesQuery(debouncedSearch, {
      skip: !crud.dialogOpen || crud.isEditMode,
    });
  const candidates = candidatesData?.users || [];

  // Search, sort and page on this page (the list is small).
  const filtered = useMemo(() => {
    const words = String(crud.search || "").toLowerCase().split(/\s+/).filter(Boolean);
    const list = (data?.salesmen || []).filter((s) => {
      const text = `${s.name} ${s.email} ${s.username} ${s.code}`.toLowerCase();
      return words.every((w) => text.includes(w));
    });
    return [...list].sort((a, b) =>
      sortBy === "sales"
        ? b.sales - a.sales || b.verifiedInvites - a.verifiedInvites
        : b.verifiedInvites - a.verifiedInvites || b.sales - a.sales,
    );
  }, [data, crud.search, sortBy]);

  const totalItems = filtered.length;
  useEffect(() => {
    crud.setTotalItems(totalItems);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [totalItems]);

  const perPage = parseInt(crud.limit, 10) || 50;
  const salesmen = filtered.slice((crud.page - 1) * perPage, crud.page * perPage);
  const totals = useMemo(
    () =>
      filtered.reduce(
        (t, s) => ({
          invites: t.invites + s.verifiedInvites,
          pending: t.pending + s.pendingInvites,
          sales: t.sales + s.sales,
        }),
        { invites: 0, pending: 0, sales: 0 },
      ),
    [filtered],
  );

  // ------------------------------- Handlers ------------------------------------
  const handleAddSalesman = () => {
    setUserSearch("");
    crud.handleAdd();
  };

  const handleEdit = (salesman) =>
    crud.openEdit(salesman, {
      ...INITIAL_FORM,
      userId: salesman._id,
      userLabel: salesman.name,
      code: salesman.code || "",
      notes: salesman.notes || "",
    });

  // Picking someone makes their invite code straight away (first name and
  // 4 digits, e.g. JOHN4821). The server still checks it isn't taken.
  const handlePickUser = (user) =>
    crud.setFormData((prev) => ({
      ...prev,
      userId: user._id,
      userLabel: user.name,
      code: suggestCode(user.name),
    }));

  const handleSubmit = async (event) => {
    event?.preventDefault?.();
    if (!crud.isEditMode && !crud.formData.userId) {
      toast.error("Choose a user", {
        description: "Search for the account to make a salesman.",
      });
      return;
    }
    const payload = {
      code: crud.formData.code.trim() || undefined,
      notes: crud.formData.notes,
    };
    try {
      await crud.submitForm(
        crud.isEditMode ? payload : { ...payload, userId: crud.formData.userId },
      );
    } catch {
      // submitForm already showed the error.
    }
  };

  const handleChange = (event) => {
    const { name, value } = event.target;
    crud.setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleToggleActive = async (salesman) => {
    try {
      const result = await updateSalesman({
        id: salesman._id,
        active: !salesman.active,
      }).unwrap();
      handleApiSuccess(result, "Salesman updated");
    } catch (error) {
      handleApiError(error, "Failed to update salesman");
    }
  };

  // Copy the link for a code typed in the Add / Edit window.
  const handleCopyCodeLink = async (code) => {
    const clean = String(code || "").trim().toUpperCase();
    if (!clean) return;
    try {
      await navigator.clipboard.writeText(inviteLink(clean));
      toast.success("Invite link copied", { description: inviteLink(clean) });
    } catch {
      toast.error("Couldn't copy the link", { description: inviteLink(clean) });
    }
  };

  const handleCopyLink = async (salesman) => {
    try {
      await navigator.clipboard.writeText(inviteLink(salesman.code));
      toast.success("Invite link copied", {
        description: `${salesman.name}'s link is ready to share.`,
      });
    } catch {
      toast.error("Couldn't copy the link", {
        description: inviteLink(salesman.code),
      });
    }
  };

  return {
    ...crud,
    columns,
    salesmen,
    totals,
    totalItems,
    isLoadingSalesmen,
    isSubmitting: isAdding || isUpdating,
    isUpdating,
    range,
    setRange,
    custom,
    setCustom,
    dates,
    sortBy,
    setSortBy,
    allSalesmen: filtered,
    userSearch,
    setUserSearch,
    candidates,
    isSearchingUsers,
    viewing,
    setViewing,
    handleAddSalesman,
    handleEdit,
    handlePickUser,
    handleChange,
    handleSubmit,
    handleToggleActive,
    handleCopyLink,
    handleCopyCodeLink,
  };
};

export default useSalesmanManagement;
