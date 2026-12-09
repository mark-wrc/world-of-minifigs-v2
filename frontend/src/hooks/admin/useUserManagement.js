import { useSelector } from "react-redux";
import { useEffect } from "react";
import {
  useGetUsersQuery,
  useUpdateUserRoleMutation,
  useUpdateUserTaxExemptMutation,
  useGetSalesmenQuery,
  useSetUserInvitedByMutation,
} from "@/redux/api/adminApi";
import {
  extractPaginatedData,
  handleApiError,
  handleApiSuccess,
} from "@/utils/apiHelpers";
import { toast } from "sonner";
import useAdminCrud from "@/hooks/admin/useAdminCrud";

const columns = [
  { key: "user", label: "Full Name" },
  { key: "username", label: "Username" },
  { key: "email", label: "Email" },
  { key: "contactNumber", label: "Contact No." },
  { key: "role", label: "Role" },
  { key: "invitedBy", label: "Invited By" },
  { key: "taxExempt", label: "Tax Exempt" },
  { key: "verified", label: "Verified" },
  { key: "createdAt", label: "Joined Date" },
];

const useUserManagement = () => {
  const { user: currentUser } = useSelector((state) => state.auth);

  // ------------------------------- Mutations ------------------------------------
  const [updateUserRole, { isLoading: isUpdatingRole }] =
    useUpdateUserRoleMutation();
  const [updateUserTaxExempt, { isLoading: isUpdatingTaxExempt }] =
    useUpdateUserTaxExemptMutation();
  const [setUserInvitedBy, { isLoading: isUpdatingInvitedBy }] =
    useSetUserInvitedByMutation();

  // Salesmen for the "Invited By" column (switched-off ones too, so an
  // existing link still shows its name).
  const { data: salesmenData } = useGetSalesmenQuery({});
  const salesmen = salesmenData?.salesmen || [];
  const invitedByOptions = (user) => [
    { value: "none", label: "None" },
    ...salesmen
      .filter((s) => s._id !== user._id)
      .map((s) => ({
        value: s._id,
        label: s.active ? s.name : `${s.name} (off)`,
      })),
  ];

  // ------------------------------- Core CRUD ------------------------------------
  const crud = useAdminCrud({
    initialFormData: {},
    createFn: null,
    updateFn: null,
    deleteFn: null,
    entityName: "user",
  });

  // ------------------------------- Fetch ------------------------------------
  const { data: usersData, isLoading: isLoadingUsers } = useGetUsersQuery({
    page: crud.page,
    limit: crud.limit,
    search: crud.search || undefined,
  });

  const {
    items: users,
    totalItems,
    totalPages,
  } = extractPaginatedData(usersData, "users");

  useEffect(() => {
    crud.setTotalItems(totalItems);
  }, [totalItems]);

  // ------------------------------- Helpers ------------------------------------
  const isCurrentUser = (user) => {
    const currentUserId = currentUser?._id || currentUser?.id;
    const userId = user._id || user.id;
    return userId === currentUserId;
  };

  const getRoleBadgeVariant = (role) => {
    switch (role) {
      case "admin":
        return "destructive";
      case "dealer":
        return "default";
      case "wholesaler":
        return "default";
      case "customer":
        return "secondary";
      default:
        return "outline";
    }
  };

  const canUpdateRole = (user) => user.role !== "admin";

  // ------------------------------- Handlers ------------------------------------
  const handleUpdateRole = async (userId, newRole) => {
    try {
      const response = await updateUserRole({
        id: userId,
        role: newRole,
      }).unwrap();

      if (response.success) {
        handleApiSuccess(response, "User role updated successfully");
      }
    } catch (error) {
      handleApiError(error, "Failed to update user role");
    }
  };

  const handleToggleTaxExempt = async (userId, currentValue) => {
    try {
      const response = await updateUserTaxExempt({
        id: userId,
        isTaxExempt: !currentValue,
      }).unwrap();
      if (response.success) {
        if (response.stripeSyncFailed) {
          toast.warning("Tax exemption saved", {
            description: response.description,
          });
        } else {
          handleApiSuccess(response, "Tax exemption updated");
        }
      }
    } catch (error) {
      handleApiError(error, "Failed to update tax exemption");
    }
  };

  const handleSetInvitedBy = async (userId, value) => {
    try {
      const response = await setUserInvitedBy({
        id: userId,
        salesmanId: value === "none" ? null : value,
      }).unwrap();
      handleApiSuccess(response, "Invited by updated");
    } catch (error) {
      handleApiError(error, "Failed to update invited by");
    }
  };

  // ------------------------------- Return ------------------------------------
  return {
    ...crud,
    users,
    totalItems,
    totalPages,
    columns,
    isLoadingUsers,
    isUpdatingRole,
    isUpdatingTaxExempt,
    isUpdatingInvitedBy,
    invitedByOptions,
    handleSetInvitedBy,
    currentUser,
    handleUpdateRole,
    handleToggleTaxExempt,
    isCurrentUser,
    getRoleBadgeVariant,
    canUpdateRole,
  };
};

export default useUserManagement;
