import React from "react";
import {
  Copy,
  Download,
  Check,
  ChevronDown,
  Search,
  UserRound,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Switch } from "@/components/ui/switch";
import AdminManagementHeader from "@/components/shared/AdminManagementHeader";
import TableLayout from "@/components/table/TableLayout";
import {
  ActionsColumn,
  TableCell,
  TimestampCells,
} from "@/components/table/BaseColumn";
import AddUpdateItemDialog from "@/components/table/AddUpdateItemDialog";
import {
  AdminFormSelect,
  AdminFormTextarea,
} from "@/components/shared/AdminFormInput";
import SalesmanInviteesDialog from "@/components/admin/salesmen/SalesmanInviteesDialog";
import { downloadCsv } from "@/components/admin/salesmen/salesmanCsv";
import { formatCurrency, formatDateShort } from "@/utils/formatting";
import useSalesmanManagement, {
  RANGE_OPTIONS,
  SORT_OPTIONS,
  inviteLink,
} from "@/hooks/admin/useSalesmanManagement";

const SalesmanManagement = () => {
  const {
    columns,
    salesmen,
    allSalesmen,
    totals,
    totalItems,
    totalPages,
    page,
    limit,
    search,
    startItem,
    endItem,
    handlePrevious,
    handleNext,
    handlePageChange,
    handleLimitChange,
    handleSearchChange,
    isLoadingSalesmen,
    isSubmitting,
    isUpdating,
    range,
    setRange,
    custom,
    setCustom,
    dates,
    sortBy,
    setSortBy,
    dialogOpen,
    isEditMode,
    formData,
    handleDialogClose,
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
  } = useSalesmanManagement();

  const rangeLabel =
    RANGE_OPTIONS.find((r) => r.value === range)?.label.toLowerCase() ||
    "all time";

  const exportCsv = () =>
    downloadCsv(
      "salesmen",
      [
        "Salesman",
        "Email",
        "Invite code",
        "Invite link",
        "Verified invites",
        "Pending",
        "Sales",
        "Active",
        "Added on",
      ],
      allSalesmen.map((s) => [
        s.name,
        s.email,
        s.code,
        inviteLink(s.code),
        s.verifiedInvites,
        s.pendingInvites,
        s.sales.toFixed(2),
        s.active ? "Yes" : "No",
        formatDateShort(s.since),
      ]),
    );

  return (
    <div className="space-y-5">
      <AdminManagementHeader
        title="Salesmen"
        description="People who invite new customers, dealers and wholesalers. Invites count once the person verifies their email."
        actionLabel="Add Salesman"
        onAction={handleAddSalesman}
      />

      {/* Totals for the chosen dates */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-lg border p-4">
          <p className="text-xs text-muted-foreground">Verified invites</p>
          <p className="text-2xl font-bold">{totals.invites}</p>
        </div>
        <div className="rounded-lg border p-4">
          <p className="text-xs text-muted-foreground">
            Pending invites
          </p>
          <p className="text-2xl font-bold">{totals.pending}</p>
        </div>
        <div className="rounded-lg border p-4">
          <p className="text-xs text-muted-foreground">
            Total sales from invites
            {range !== "all" && ` (${rangeLabel})`}
          </p>
          <p className="text-2xl font-bold text-success">
            {formatCurrency(totals.sales)}
          </p>
        </div>
      </div>

      <TableLayout
        searchPlaceholder="Search salesmen..."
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
        data={salesmen}
        isLoading={isLoadingSalesmen}
        searchExtra={
          <>
            {/* Outline, styled like the filters beside it (as Orders' Backorder Report). */}
            <Button
              variant="outline"
              className="border-border/50 dark:border-input/30 bg-transparent shadow-none font-normal hover:bg-transparent hover:text-foreground dark:hover:bg-transparent"
              onClick={exportCsv}
              disabled={!allSalesmen.length}
            >
              <Download className="size-4 text-muted-foreground" />
              Export CSV
            </Button>
            {range === "custom" && (
              <>
                <Input
                  type="date"
                  aria-label="From"
                  value={custom.from}
                  max={custom.to || undefined}
                  onChange={(e) =>
                    setCustom((prev) => ({ ...prev, from: e.target.value }))
                  }
                  className="w-36"
                />
                <Input
                  type="date"
                  aria-label="To"
                  value={custom.to}
                  min={custom.from || undefined}
                  onChange={(e) =>
                    setCustom((prev) => ({ ...prev, to: e.target.value }))
                  }
                  className="w-36"
                />
              </>
            )}
            <AdminFormSelect
              value={range}
              onValueChange={setRange}
              options={RANGE_OPTIONS}
              triggerClassName="w-36"
            />
            <AdminFormSelect
              value={sortBy}
              onValueChange={setSortBy}
              options={SORT_OPTIONS}
              triggerClassName="w-36"
            />
          </>
        }
        renderRow={(s) => (
          <>
            {/* Salesman */}
            <TableCell maxWidth="220px">
              <div className="flex flex-col">
                <span className="font-medium">{s.name}</span>
                <span className="text-xs text-muted-foreground">{s.email}</span>
              </div>
            </TableCell>

            {/* Invite link */}
            <TableCell truncate={false}>
              <div className="inline-flex items-center gap-1.5 max-w-80">
                <span className="truncate text-xs" title={inviteLink(s.code)}>
                  {inviteLink(s.code)}
                </span>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  // The ghost style has white text; keep the icon visible.
                  className="size-7 shrink-0 text-foreground/70 hover:bg-muted hover:text-foreground"
                  title="Copy invite link"
                  aria-label={`Copy ${s.name}'s invite link`}
                  onClick={() => handleCopyLink(s)}
                >
                  <Copy className="size-3.5" />
                </Button>
              </div>
            </TableCell>

            {/* Verified invites */}
            <TableCell className="font-semibold">{s.verifiedInvites}</TableCell>

            {/* Pending */}
            <TableCell className="text-muted-foreground">
              {s.pendingInvites}
            </TableCell>

            {/* Sales */}
            <TableCell className="font-bold text-success">
              {formatCurrency(s.sales)}
            </TableCell>

            {/* Active */}
            <TableCell truncate={false}>
              <div
                className="flex justify-center"
                title={
                  s.accountActive
                    ? undefined
                    : "Their account is switched off, so they're hidden from sign-up"
                }
              >
                <Switch
                  checked={s.active}
                  onCheckedChange={() => handleToggleActive(s)}
                  disabled={isUpdating}
                />
              </div>
            </TableCell>

            {/* Added on */}
            <TimestampCells createdAt={s.since} />

            <ActionsColumn
              onView={() => setViewing(s)}
              viewTitle="View invites"
              onEdit={() => handleEdit(s)}
            />
          </>
        )}
      />

      {/* Add / Edit */}
      <AddUpdateItemDialog
        open={dialogOpen}
        onOpenChange={handleDialogClose}
        mode={isEditMode ? "edit" : "add"}
        title={isEditMode ? "Edit Salesman" : "Add Salesman"}
        description={
          isEditMode
            ? formData.userLabel
            : "Pick a WOM account. They'll get an invite link to share."
        }
        onSubmit={handleSubmit}
        isLoading={isSubmitting}
        submitButtonText={isEditMode ? "Save" : "Add Salesman"}
      >
        <div className="space-y-4">
          {!isEditMode && (
            <div className="space-y-2">
              <Label>Account</Label>
              {/* Select with a search box inside, like the other pickers */}
              <DropdownMenu onOpenChange={(open) => !open && setUserSearch("")}>
                <DropdownMenuTrigger asChild disabled={isSubmitting}>
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full justify-between font-normal shadow-none hover:bg-input/50"
                  >
                    <span
                      className={
                        formData.userId ? "truncate" : "text-muted-foreground"
                      }
                    >
                      {formData.userLabel || "Select an account"}
                    </span>
                    <ChevronDown className="size-4 opacity-50" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent className="w-(--radix-dropdown-menu-trigger-width) p-0">
                  <DropdownMenuLabel className="border-b p-0">
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                      <Input
                        type="text"
                        placeholder="Search accounts..."
                        value={userSearch}
                        onChange={(e) => setUserSearch(e.target.value)}
                        onKeyDown={(e) => e.stopPropagation()}
                        className="h-9 w-full border-0 shadow-none pl-9 pr-3 bg-transparent focus-visible:ring-0"
                        autoComplete="off"
                      />
                    </div>
                  </DropdownMenuLabel>
                  <div className="max-h-64 overflow-y-auto p-1">
                    {isSearchingUsers ? (
                      <div className="p-2 text-sm text-center text-muted-foreground">
                        Searching...
                      </div>
                    ) : candidates.length === 0 ? (
                      <div className="p-2 text-sm text-center text-muted-foreground">
                        No verified accounts found
                      </div>
                    ) : (
                      candidates.map((u) => (
                        <DropdownMenuItem
                          key={u._id}
                          onSelect={() => handlePickUser(u)}
                          // Light grey hover (menu items default to red)
                          className="justify-between focus:bg-muted focus:text-foreground"
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <span className="flex size-8 shrink-0 items-center justify-center rounded-full border bg-background">
                              <UserRound className="size-4 text-foreground/60" />
                            </span>
                            <span className="min-w-0">
                              <span className="block truncate font-semibold">
                                {u.name}{" "}
                                <span className="font-normal capitalize text-foreground/60">
                                  · {u.role}
                                </span>
                              </span>
                              <span className="block truncate text-xs text-foreground/70">
                                {u.email}
                              </span>
                            </span>
                          </span>
                          {formData.userId === u._id && (
                            <Check className="size-4 shrink-0" />
                          )}
                        </DropdownMenuItem>
                      ))
                    )}
                  </div>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          )}

          <div className="flex items-end gap-2">
            {/* The whole invite link: the address is fixed, the code at the
                end can be edited. */}
            <div className="flex-1 min-w-0 space-y-2">
              <Label htmlFor="code">Invite Link</Label>
              <div className="flex h-9 items-center rounded-md border bg-transparent text-sm focus-within:ring-[3px] focus-within:ring-ring/50 focus-within:border-ring">
                <span className="pl-3 text-muted-foreground whitespace-nowrap select-none">
                  {inviteLink("")}
                </span>
                <input
                  id="code"
                  name="code"
                  value={formData.code}
                  onChange={handleChange}
                  placeholder="CODE"
                  maxLength={30}
                  autoComplete="off"
                  className="h-full min-w-0 flex-1 bg-transparent pr-3 font-medium uppercase outline-none placeholder:normal-case placeholder:font-normal"
                />
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="shadow-none"
              disabled={!formData.code.trim()}
              title="Copy invite link"
              aria-label="Copy invite link"
              onClick={() => handleCopyCodeLink(formData.code)}
            >
              <Copy className="size-4" />
            </Button>
          </div>

          <AdminFormTextarea
            label="Notes (optional)"
            name="notes"
            value={formData.notes}
            onChange={handleChange}
            placeholder="Staff only, e.g. commission agreed, area covered"
            rows={3}
            maxLength={500}
          />
        </div>
      </AddUpdateItemDialog>

      <SalesmanInviteesDialog
        salesman={viewing}
        dates={dates}
        rangeLabel={rangeLabel}
        onOpenChange={(open) => !open && setViewing(null)}
      />
    </div>
  );
};

export default SalesmanManagement;
