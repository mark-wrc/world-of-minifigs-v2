import React from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";

const AdminManagementHeader = ({
  title,
  description,
  actionLabel,
  onAction,
  secondaryAction = null, // optional button shown left of the main action
}) => {
  const mainAction = actionLabel && (
    <Button variant="accent" onClick={onAction}>
      <Plus className="size-4" />
      {actionLabel}
    </Button>
  );

  return (
    <div
      className={
        secondaryAction
          ? "flex flex-col gap-4 md:flex-row md:items-center md:justify-between"
          : "flex items-center justify-between"
      }
    >
      <div>
        <h1 className="text-3xl font-bold">{title}</h1>
        {description && (
          <p className="text-sm text-popover-foreground/80 mt-2">{description}</p>
        )}
      </div>

      {secondaryAction ? (
        <div className="flex flex-wrap items-center gap-2">
          {secondaryAction}
          {mainAction}
        </div>
      ) : (
        mainAction
      )}
    </div>
  );
};

export default AdminManagementHeader;
