import React, { useEffect, useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  useCreateInventoryCategoryMutation,
  useUpdateInventoryCategoryMutation,
  useDeleteInventoryCategoryMutation,
} from "@/redux/api/adminApi";

const MAX_LABEL = 40;

// Show the server's own message (e.g. "Megafigs already exists").
const showError = (err, fallback) =>
  toast.error(err?.data?.message || fallback, {
    description: err?.data?.description,
  });

// Add, rename and delete General Inventory categories. Each category is a
// General Inventory tab, and its items can be picked in add-ons and flash
// sales. Built-in categories are listed but can't be changed; an added one can
// only be deleted once it has no items.
const ManageInventoryCategoriesDialog = ({
  open,
  onOpenChange,
  categories,
  onRefresh,
  onAdded,
  onDeleted,
}) => {
  const [newLabel, setNewLabel] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [editLabel, setEditLabel] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  const [createCategory, { isLoading: isCreating }] =
    useCreateInventoryCategoryMutation();
  const [updateCategory, { isLoading: isUpdating }] =
    useUpdateInventoryCategoryMutation();
  const [deleteCategory, { isLoading: isDeleting }] =
    useDeleteInventoryCategoryMutation();

  // Fresh item counts each time the window opens.
  useEffect(() => {
    if (open) onRefresh?.();
  }, [open, onRefresh]);

  // Closing clears anything half-typed.
  const handleOpenChange = (next) => {
    if (!next) {
      setNewLabel("");
      setEditingId(null);
      setConfirmDeleteId(null);
    }
    onOpenChange(next);
  };

  const handleAdd = async (e) => {
    e.preventDefault();
    const label = newLabel.trim();
    if (!label) return;
    try {
      const res = await createCategory({ label }).unwrap();
      toast.success(res.message || "Category added", {
        description: res.description,
      });
      setNewLabel("");
      onAdded?.(res.category);
    } catch (err) {
      showError(err, "Couldn't add the category");
    }
  };

  const handleRename = async (id) => {
    const label = editLabel.trim();
    if (!label) return;
    try {
      const res = await updateCategory({ id, label }).unwrap();
      toast.success(res.message || "Category renamed", {
        description: res.description,
      });
      setEditingId(null);
    } catch (err) {
      showError(err, "Couldn't rename the category");
    }
  };

  const handleDelete = async (category) => {
    try {
      const res = await deleteCategory(category._id).unwrap();
      toast.success(res.message || "Category deleted", {
        description: res.description,
      });
      setConfirmDeleteId(null);
      onDeleted?.(category);
    } catch (err) {
      showError(err, "Couldn't delete the category");
    }
  };

  const busy = isCreating || isUpdating || isDeleting;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Categories</DialogTitle>
          <DialogDescription>
            Each category is a General Inventory tab. Its items can be picked
            in dealer add-ons and flash sales.
          </DialogDescription>
        </DialogHeader>

        {/* Add a category */}
        <form onSubmit={handleAdd} className="flex gap-2">
          <div className="flex-1">
            <Input
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              placeholder="New category name, e.g. Megafigs"
              maxLength={MAX_LABEL}
              disabled={busy}
              aria-label="New category name"
            />
          </div>
          <Button type="submit" disabled={busy || !newLabel.trim()}>
            <Plus className="size-4" />
            Add
          </Button>
        </form>

        {/* Existing categories */}
        <ul className="max-h-80 overflow-y-auto divide-y rounded-md border">
          {categories.map((cat) => {
            const count = cat.itemCount ?? 0;
            const isEditing = editingId === cat._id;
            const isConfirming = confirmDeleteId === cat._id;
            return (
              <li
                key={cat.value}
                className="flex items-center gap-2 px-3 py-2 text-sm"
              >
                {isEditing ? (
                  <form
                    className="flex flex-1 gap-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleRename(cat._id);
                    }}
                  >
                    <div className="flex-1">
                      <Input
                        value={editLabel}
                        onChange={(e) => setEditLabel(e.target.value)}
                        maxLength={MAX_LABEL}
                        disabled={busy}
                        autoFocus
                        aria-label={`New name for ${cat.label}`}
                      />
                    </div>
                    <Button
                      type="submit"
                      size="sm"
                      disabled={busy || !editLabel.trim()}
                    >
                      Save
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setEditingId(null)}
                      disabled={busy}
                    >
                      Cancel
                    </Button>
                  </form>
                ) : (
                  <>
                    <span className="flex-1 font-medium">{cat.label}</span>
                    <span className="text-xs text-muted-foreground whitespace-nowrap">
                      {cat.builtIn
                        ? "Built-in"
                        : `${count} item${count === 1 ? "" : "s"}`}
                    </span>
                    {!cat.builtIn &&
                      (isConfirming ? (
                        <>
                          <span className="text-xs">Delete?</span>
                          <Button
                            size="sm"
                            variant="destructive"
                            onClick={() => handleDelete(cat)}
                            disabled={busy}
                          >
                            Yes, delete
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setConfirmDeleteId(null)}
                            disabled={busy}
                          >
                            No
                          </Button>
                        </>
                      ) : (
                        <>
                          <Button
                            size="icon-sm"
                            variant="outline"
                            title={`Rename ${cat.label}`}
                            aria-label={`Rename ${cat.label}`}
                            onClick={() => {
                              setConfirmDeleteId(null);
                              setEditingId(cat._id);
                              setEditLabel(cat.label);
                            }}
                            disabled={busy}
                          >
                            <Pencil className="size-3.5" />
                          </Button>
                          <Button
                            size="icon-sm"
                            variant="outline"
                            title={
                              count > 0
                                ? "Delete its items first"
                                : `Delete ${cat.label}`
                            }
                            aria-label={`Delete ${cat.label}`}
                            onClick={() => {
                              setEditingId(null);
                              setConfirmDeleteId(cat._id);
                            }}
                            disabled={busy || count > 0}
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        </>
                      ))}
                  </>
                )}
              </li>
            );
          })}
        </ul>
      </DialogContent>
    </Dialog>
  );
};

export default ManageInventoryCategoriesDialog;
