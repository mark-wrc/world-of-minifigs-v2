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
import AddUpdateItemDialog from "@/components/table/AddUpdateItemDialog";
import DeleteDialog from "@/components/table/DeleteDialog";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { formatCurrency } from "@/utils/formatting";
import useDiscountCodeManagement from "@/hooks/admin/useDiscountCodeManagement";
import {
  DISCOUNT_KINDS,
  DISCOUNT_ORDER_TYPES,
  describeDiscount,
  orderTypeLabel,
} from "@shared/discountCodes";

const KIND_OPTIONS = [
  { value: DISCOUNT_KINDS.PERCENT, label: "Percent off (%)" },
  { value: DISCOUNT_KINDS.AMOUNT, label: "Dollar amount off ($)" },
];

const shortDate = (value) =>
  value
    ? new Date(value).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : null;

const datesText = (startsAt, endsAt) => {
  const from = shortDate(startsAt);
  const to = shortDate(endsAt);
  if (from && to) return `${from} – ${to}`;
  if (from) return `From ${from}`;
  if (to) return `Until ${to}`;
  return "No end date";
};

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
    toggleOrderType,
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
        description="Codes customers type in the cart before checkout. Codes made in Stripe still work on the Stripe payment page."
        actionLabel="Add Discount Code"
        onAction={handleAdd}
      />

      <TableLayout
        searchPlaceholder="Search codes or notes..."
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
              {item.note && (
                <span className="block text-xs text-muted-foreground">
                  {item.note}
                </span>
              )}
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
              {item.orderTypes?.length
                ? item.orderTypes.map(orderTypeLabel).join(", ")
                : "All orders"}
              {item.oncePerCustomer && (
                <span className="block text-xs text-muted-foreground">
                  Once per customer
                </span>
              )}
            </TableCell>

            <TableCell>{datesText(item.startsAt, item.endsAt)}</TableCell>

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

          <AdminFormInput
            label="Note (only admins see this)"
            name="note"
            placeholder="BAMCON 2026 lottery prize"
            value={formData.note}
            onChange={handleChange}
            disabled={isSubmitting}
            maxLength={200}
          />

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

          <div className="space-y-2">
            <Label>Works on</Label>
            <div className="flex flex-wrap gap-4">
              {DISCOUNT_ORDER_TYPES.map((t) => (
                <label
                  key={t.value}
                  className="flex items-center gap-2 text-sm cursor-pointer"
                >
                  <Checkbox
                    checked={formData.orderTypes.includes(t.value)}
                    onCheckedChange={(v) => toggleOrderType(t.value)(v === true)}
                    disabled={isSubmitting}
                  />
                  {t.label}
                </label>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              None ticked = all orders.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <AdminFormInput
              label="Starts (optional)"
              name="startsAt"
              type="date"
              value={formData.startsAt}
              onChange={handleChange}
              disabled={isSubmitting}
            />
            <AdminFormInput
              label="Ends (optional)"
              name="endsAt"
              type="date"
              value={formData.endsAt}
              onChange={handleChange}
              disabled={isSubmitting}
            />
          </div>

          <VisibilitySwitch
            id="oncePerCustomer"
            label="Once per customer"
            description="Each customer account can use this code one time."
            checked={formData.oncePerCustomer}
            onChange={handleValueChange("oncePerCustomer")}
            disabled={isSubmitting}
          />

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
