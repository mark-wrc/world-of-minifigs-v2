import React from "react";
import { Check, Clock, Download, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import ViewAdminDialog from "@/components/table/ViewAdminDialog";
import { useGetSalesmanInviteesQuery } from "@/redux/api/adminApi";
import { formatCurrency, formatDateShort } from "@/utils/formatting";
import { downloadCsv } from "@/components/admin/salesmen/salesmanCsv";

// The people a salesman invited: who verified, and what each one spent
// (in the date range chosen on the Salesmen page).
const SalesmanInviteesDialog = ({
  salesman,
  dates,
  rangeLabel,
  onOpenChange,
}) => {
  const open = Boolean(salesman);
  const { data, isFetching } = useGetSalesmanInviteesQuery(
    { id: salesman?._id, ...dates },
    { skip: !open, refetchOnMountOrArgChange: true },
  );
  const invitees = data?.invitees || [];
  const verified = invitees.filter((i) => i.isVerified).length;
  const spent = invitees.reduce((n, i) => n + i.spent, 0);

  const exportCsv = () =>
    downloadCsv(
      `invitees-${salesman?.code || "salesman"}`,
      ["Name", "Email", "Account", "Signed up", "Verified", "Spent"],
      invitees.map((i) => [
        i.name,
        i.email,
        i.role,
        formatDateShort(i.invitedAt),
        i.isVerified ? "Yes" : "No",
        i.spent.toFixed(2),
      ]),
    );

  return (
    <ViewAdminDialog
      pinTitleAndButtons
      open={open}
      onOpenChange={onOpenChange}
      title={salesman ? `${salesman.name}'s Invites` : "Invites"}
      className="sm:max-w-3xl"
      footerActions={
        <Button onClick={exportCsv} disabled={!invitees.length}>
          <Download className="size-4" />
          Export CSV
        </Button>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-3 gap-2 text-xs">
          <div className="rounded-md border p-3">
            <p className="text-muted-foreground">Pending invites</p>
            <p className="font-bold text-lg">{invitees.length - verified}</p>
          </div>
          <div className="rounded-md border p-3">
            <p className="text-muted-foreground">Verified invites</p>
            <p className="font-bold text-lg text-success">{verified}</p>
          </div>
          <div className="rounded-md border p-3">
            <p className="text-muted-foreground">Sales ({rangeLabel})</p>
            <p className="font-bold text-lg text-success">
              {formatCurrency(spent)}
            </p>
          </div>
        </div>

        <div className="rounded-lg border divide-y max-h-[55vh] overflow-y-auto text-xs">
          {isFetching && <p className="p-3 text-muted-foreground">Loading…</p>}
          {!isFetching && !invitees.length && (
            <p className="p-3 text-muted-foreground">
              No one has signed up yet.
            </p>
          )}
          {!isFetching &&
            invitees.map((i) => (
              <div
                key={i._id}
                className="grid grid-cols-[1fr_auto] items-center gap-3 p-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="size-9 shrink-0 rounded-full border bg-background grid place-items-center">
                    <UserRound className="size-4 text-foreground/60" />
                  </div>
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 min-w-0">
                      <p className="font-semibold truncate">
                        {i.name}{" "}
                        <span className="font-normal capitalize text-muted-foreground">
                          · {i.role}
                        </span>
                      </p>
                      <span
                        className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          i.isVerified
                            ? "bg-success/15 text-success"
                            : "bg-amber-400/20 text-amber-700 dark:text-amber-400"
                        }`}
                      >
                        {i.isVerified ? (
                          <Check className="size-3" />
                        ) : (
                          <Clock className="size-3" />
                        )}
                        {i.isVerified ? "Verified" : "Pending"}
                      </span>
                    </div>
                    <p className="text-muted-foreground truncate">
                      {i.email} · signed up {formatDateShort(i.invitedAt)}
                    </p>
                  </div>
                </div>
                <span className="shrink-0 font-bold w-20 text-right text-success">
                  {formatCurrency(i.spent)}
                </span>
              </div>
            ))}
        </div>
      </div>
    </ViewAdminDialog>
  );
};

export default SalesmanInviteesDialog;
