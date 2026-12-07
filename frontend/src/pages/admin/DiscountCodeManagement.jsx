import React from "react";
import AdminManagementHeader from "@/components/shared/AdminManagementHeader";
import TableLayout from "@/components/table/TableLayout";
import {
  ActionsColumn,
  TableCell,
  StatusCell,
} from "@/components/table/BaseColumn";
import VisibilitySwitch from "@/components/shared/VisibilitySwitch";
import {
  AdminFormInput,
  AdminFormNumberInput,
  AdminFormSelect,
} from "@/components/shared/AdminFormInput";
import { formatCurrency } from "@/utils/formatting";
import AddUpdateItemDialog from "@/components/table/AddUpdateItemDialog";
import DeleteDialog from "@/components/table/DeleteDialog";
import useDiscountCodeManagement from "@/hooks/admin/useDiscountCodeManagement";
import { DISCOUNT_KINDS, describeDiscount } from "@shared/discountCodes";

const KIND_OPTIONS = [
  { value: DISCOUNT_KINDS.PERCENT, label: "Percent off (%)" },
  { value: DISCOUNT_KINDS.AMOUNT, label: "Dollar amount off ($)" },
];

const shortDate = (value) =>
  new Date(value).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

const DiscountCodeManagement = () => {
  const {
    dialogOpen,
    deleteDialogOpen,
    selectedItem,
    dialogMode,
    formData,
    limit,
    page,
    search,
    discountCodes,
    totalItems,
    totalPages,
    startItem,
    endItem,
    handlePrevious,
    handleNext,
    columns,
    isLoadingCodes,
    isSubmitting,
    isDeleting,
    handleChange,
    handleValueChange,
    handleSubmit,
    handleDialogClose,
    handleAdd,
    handleEdit,
    handleDelete,
    handleConfirmDelete,
    handlePageChange,
    handleLimitChange,
    handleSearchChange,
    setDeleteDialogOpen,
  } = useDiscountCodeManagement();

  const isPercent = formData.kind === DISCOUNT_KINDS.PERCENT;

  return (
    <div className="space-y-5">
      <AdminManagementHeader
        title="Discount Codes"
        description="Codes customers type before checkout. They work with Stripe and Square."
        actionLabel="Add Discount Code"
        onAction={handleAdd}
      />

      <TableLayout
        searchPlaceholder="Search codes..."
        searchValue={search}
        onSearchChange={handleSearchChange}
        entriesValue={limit}
        onEntriesChange={handleLimitChange}
        page={page}
        onPageChange={handlePageChange}
        totalItems={totalItems}
        totalPages={totalPages}
        startItem={startItem}
        endItem={endItem}
        onPrevious={handlePrevious}
        onNext={handleNext}
        columns={columns}
        data={discountCodes}
        isLoading={isLoadingCodes}
        renderRow={(item) => (
          <>
            <TableCell maxWidth="220px">
              <span className="font-bold">{item.code}</span>
            </TableCell>

            <TableCell>
              {describeDiscount(item)}
              {item.minOrder > 0 && (
                <span className="block text-xs text-muted-foreground">
                  Orders of {formatCurrency(item.minOrder)}+
                </span>
              )}
            </TableCell>

            <TableCell>
              {item.endsAt ? shortDate(item.endsAt) : "No end date"}
            </TableCell>

            <TableCell>
              {item.uses || 0}
              {item.maxUses ? ` of ${item.maxUses}` : ""}
            </TableCell>

            <StatusCell isActive={item.isActive} />

            <ActionsColumn
              onEdit={() => handleEdit(item)}
              onDelete={() => handleDelete(item)}
            />
          </>
        )}
      />

      <AddUpdateItemDialog
        open={dialogOpen}
        onOpenChange={handleDialogClose}
        mode={dialogMode}
        entityName="Discount Code"
        onSubmit={handleSubmit}
        isLoading={isSubmitting}
      >
        <div className="space-y-4">
          <AdminFormInput
            label="Code"
            name="code"
            placeholder="SUMMER10"
            value={formData.code}
            onChange={handleChange}
            disabled={isSubmitting}
            maxLength={30}
            required
          />
          <p className="-mt-2 text-xs text-muted-foreground">
            What customers type. Letters, numbers and dashes. Capitals or not
            doesn&apos;t matter.
          </p>

          <div className="grid grid-cols-2 gap-4">
            <AdminFormSelect
              label="Discount type"
              name="kind"
              value={formData.kind}
              onValueChange={handleValueChange("kind")}
              options={KIND_OPTIONS}
              disabled={isSubmitting}
            />
            <AdminFormInput
              label={isPercent ? "Percent off" : "Dollars off"}
              name="value"
              inputMode="decimal"
              placeholder={isPercent ? "10" : "25.00"}
              value={formData.value}
              onChange={handleChange}
              disabled={isSubmitting}
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <AdminFormInput
              label="Minimum order ($)"
              name="minOrder"
              inputMode="decimal"
              placeholder="No minimum"
              value={formData.minOrder}
              onChange={handleChange}
              disabled={isSubmitting}
            />
            <AdminFormNumberInput
              label="Times it can be used"
              name="maxUses"
              placeholder="No limit"
              value={formData.maxUses}
              onChange={handleChange}
              disabled={isSubmitting}
            />
          </div>
          <p className="-mt-2 text-xs text-muted-foreground">
            The minimum is the items only, before shipping and tax. Cancelled
            orders give their use back.
          </p>

          <AdminFormInput
            label="End date (optional)"
            name="endsAt"
            type="date"
            value={formData.endsAt}
            onChange={handleChange}
            disabled={isSubmitting}
          />
          <p className="-mt-2 text-xs text-muted-foreground">
            The code works until the end of that day. Empty = no end date.
          </p>

          <VisibilitySwitch
            label="Active"
            description="Turn off to stop the code working. Orders that already used it keep their discount."
            checked={formData.isActive}
            onChange={handleValueChange("isActive")}
            disabled={isSubmitting}
          />
        </div>
      </AddUpdateItemDialog>

      <DeleteDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        itemName={selectedItem?.code}
        title="Delete Discount Code"
        onConfirm={handleConfirmDelete}
        isLoading={isDeleting}
      />
    </div>
  );
};

export default DiscountCodeManagement;
