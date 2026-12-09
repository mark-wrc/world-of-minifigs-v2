import React, { useState } from "react";
import {
  Check,
  Clock,
  Copy,
  Link2,
  MailCheck,
  Send,
  UserPlus,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import LoadingSpinner from "@/components/shared/LoadingSpinner";
import { useGetMyInvitesQuery } from "@/redux/api/authApi";
import { formatDateShort } from "@/utils/formatting";

const FILTERS = [
  { value: "all", label: "All" },
  { value: "verified", label: "Verified" },
  { value: "pending", label: "Pending" },
];

const STEPS = [
  {
    icon: Send,
    title: "Share your link",
    text: "Send it by chat, email or social media.",
  },
  {
    icon: UserPlus,
    title: "They sign up",
    text: "You're picked as the person who invited them.",
  },
  {
    icon: MailCheck,
    title: "They verify",
    text: "Once their email is verified, the invite counts.",
  },
];

const initialsOf = (name = "") =>
  name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("") || "?";

// One count in the counts row: icon, number, label.
const Stat = ({ icon, label, value, tone }) => {
  const Icon = icon;
  return (
    <div className="flex flex-col items-center text-center px-2 py-1">
      <div className={`size-10 rounded-full grid place-items-center ${tone}`}>
        <Icon className="size-5" />
      </div>
      <p className="mt-3 text-3xl font-extrabold leading-none">{value}</p>
      <p className="mt-1.5 text-sm text-muted-foreground">{label}</p>
    </div>
  );
};

// "My Invites": a salesman's own invite link, their counts, and the people
// who signed up with it.
const InviteLink = () => {
  const { data, isLoading, isError } = useGetMyInvitesQuery(undefined, {
    refetchOnMountOrArgChange: true,
  });
  const [copied, setCopied] = useState(false);
  const [filter, setFilter] = useState("all");

  const code = data?.code;
  const link = code
    ? `${window.location.origin}/?ref=${encodeURIComponent(code)}`
    : "";
  const invitees = data?.invitees || [];
  const verified = data?.verifiedInvites || 0;
  const pending = data?.pendingInvites || 0;
  const total = verified + pending;
  const shown = invitees.filter((i) =>
    filter === "all"
      ? true
      : filter === "verified"
        ? i.isVerified
        : !i.isVerified,
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      toast.success("Invite link copied", { description: link });
    } catch {
      toast.error("Couldn't copy the link", {
        description: "Select the link and copy it instead.",
      });
    }
  };

  if (isLoading) {
    return (
      <div className="py-32 flex justify-center">
        <LoadingSpinner />
      </div>
    );
  }

  if (isError || !code) {
    return (
      <div className="mx-auto max-w-xl px-5 py-24 text-center">
        <div className="mx-auto mb-4 size-14 rounded-full bg-muted grid place-items-center">
          <Link2 className="size-6 text-muted-foreground" />
        </div>
        <h1 className="text-2xl font-extrabold">No invite link</h1>
        <p className="text-sm text-muted-foreground mt-2">
          Invite links are for World of Minifigs salesmen.
        </p>
      </div>
    );
  }

  return (
    <div className="w-full px-5 py-10 space-y-6">
      {/* Title */}
      <div>
        <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight">
          My Invites
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Share your link and track everyone who joins World of Minifigs through
          you.
        </p>
      </div>

      <div className="grid gap-3 lg:grid-cols-5">
        {/* Invite link (left) */}
        <section className="lg:col-span-3 rounded-2xl border bg-card p-6 md:p-8">
          <div className="space-y-6">
            <div>
              <p className="flex items-center gap-2 text-sm font-semibold text-amber-600 dark:text-amber-400">
                <Link2 className="size-4" />
                Your invite link
              </p>
              <p className="text-muted-foreground text-sm mt-1">
                Anyone who signs up with this link is added to your invites.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                readOnly
                value={link}
                aria-label="Your invite link"
                onFocus={(e) => e.target.select()}
                className="h-12 min-w-0 flex-1 rounded-lg border bg-muted/50 px-4 font-mono text-sm outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
              />
              <Button
                type="button"
                onClick={handleCopy}
                className="h-12 px-6 bg-amber-400 text-neutral-950 font-bold hover:bg-amber-300"
              >
                {copied ? (
                  <Check className="size-4" />
                ) : (
                  <Copy className="size-4" />
                )}
                {copied ? "Copied" : "Copy link"}
              </Button>
            </div>

            <div className="grid gap-4 sm:grid-cols-3 pt-2 border-t">
              {STEPS.map((step, i) => (
                <div key={step.title} className="pt-4 flex gap-3">
                  <div className="size-8 shrink-0 rounded-full bg-amber-400/15 grid place-items-center text-amber-600 dark:text-amber-400">
                    <step.icon className="size-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold">
                      <span className="text-muted-foreground mr-1">
                        {i + 1}.
                      </span>
                      {step.title}
                    </p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {step.text}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Counts (right): one card, the three counts side by side */}
        <aside className="lg:col-span-2 rounded-2xl border bg-card p-6 md:p-8 flex flex-col">
          <div>
            <p className="flex items-center gap-2 text-sm font-semibold text-amber-600 dark:text-amber-400">
              <Users className="size-4" />
              Your invites
            </p>
            <p className="text-muted-foreground text-sm mt-1">
              Pending means they signed up but haven't verified their email yet.
            </p>
          </div>
          <div className="my-auto pt-6 grid grid-cols-3 divide-x">
            <Stat
              icon={Clock}
              label="Pending"
              value={pending}
              tone="bg-amber-400/20 text-amber-600 dark:text-amber-400"
            />
            <Stat
              icon={Check}
              label="Verified"
              value={verified}
              tone="bg-success/15 text-success"
            />
            <Stat
              icon={Users}
              label="Total"
              value={total}
              tone="bg-muted text-foreground"
            />
          </div>
        </aside>
      </div>

      {/* People */}
      <section className="rounded-2xl border bg-card">
        <div className="flex flex-wrap items-center justify-between gap-3 p-5 border-b">
          <div>
            <h2 className="text-lg font-bold">People you invited</h2>
            <p className="text-xs text-muted-foreground">Newest first</p>
          </div>
          <div className="inline-flex rounded-lg bg-muted p-1">
            {FILTERS.map((f) => (
              <button
                key={f.value}
                type="button"
                onClick={() => setFilter(f.value)}
                className={`px-3 py-1.5 text-sm rounded-md transition-colors cursor-pointer ${
                  filter === f.value
                    ? "bg-card shadow-sm font-semibold text-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {!shown.length ? (
          <div className="py-16 text-center">
            <div className="mx-auto mb-3 size-12 rounded-full bg-muted grid place-items-center">
              <UserPlus className="size-5 text-muted-foreground" />
            </div>
            <p className="font-semibold">
              {invitees.length ? "No one here" : "No one has signed up yet"}
            </p>
            <p className="text-sm text-muted-foreground mt-1">
              {invitees.length
                ? "Try another filter."
                : "Share your link to get your first invite."}
            </p>
          </div>
        ) : (
          <ul className="divide-y">
            {shown.map((i) => (
              <li key={i._id} className="flex items-center gap-4 px-5 py-4">
                <div className="size-10 shrink-0 rounded-full bg-secondary text-secondary-foreground grid place-items-center text-sm font-bold">
                  {initialsOf(i.name)}
                </div>
                <div className="min-w-0 flex-1">
                  {/* Name ... badge at the end */}
                  <div className="flex items-center justify-between gap-3">
                    <p className="font-semibold truncate">{i.name}</p>
                    <span
                      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${
                        i.isVerified
                          ? "bg-success/15 text-success"
                          : "bg-amber-400/20 text-amber-700 dark:text-amber-400"
                      }`}
                    >
                      {i.isVerified ? (
                        <Check className="size-3.5" />
                      ) : (
                        <Clock className="size-3.5" />
                      )}
                      {i.isVerified ? "Verified" : "Pending"}
                    </span>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Signed up {formatDateShort(i.invitedAt)}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};

export default InviteLink;
