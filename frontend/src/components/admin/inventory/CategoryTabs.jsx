import React, { useMemo, useState } from "react";
import { ChevronDown, Search } from "lucide-react";
import { Input } from "@/components/ui/input";

// Show a search box in the "More" panel once there are this many added
// categories.
const SEARCH_FROM = 9;

const tabClasses = (active) =>
  [
    "shrink-0 whitespace-nowrap px-4 py-2 text-sm font-medium transition-colors cursor-pointer",
    active
      ? "border-b-2 border-primary text-primary"
      : "text-muted-foreground hover:text-foreground",
  ].join(" ");

// General Inventory category tabs: the built-in categories as tabs, and the
// ones admins added under a "More" tab that opens a list (with a search box
// when there are many). When an added category is picked, the More tab shows
// its name. Used on General Inventory and in the add-on / flash sale pickers.
//
// - categories: [{ value, label, builtIn }]
// - value / onChange: the selected category value
// - activeRef: put on the active tab (the pickers scroll it into view)
// - rowClassName: extra classes for the tab row
// - actions: shown at the right end of the tab row (e.g. a button)
const CategoryTabs = ({
  categories,
  value,
  onChange,
  activeRef,
  rowClassName = "",
  actions = null,
}) => {
  const [moreOpen, setMoreOpen] = useState(false);
  const [moreSearch, setMoreSearch] = useState("");

  const builtIn = categories.filter((c) => c.builtIn);
  const added = categories.filter((c) => !c.builtIn);
  const activeAdded = added.find((c) => c.value === value);

  const shownAdded = useMemo(() => {
    const q = moreSearch.trim().toLowerCase();
    return q ? added.filter((c) => c.label.toLowerCase().includes(q)) : added;
  }, [added, moreSearch]);

  const pick = (next) => {
    setMoreOpen(false);
    setMoreSearch("");
    onChange(next);
  };

  // Keep focus where it is (the pickers live inside a drop-down menu).
  const keepFocus = (e) => e.preventDefault();

  return (
    <div className="border-b">
      <div className={`flex items-end gap-2 ${rowClassName}`}>
        <div className="flex flex-1 flex-wrap">
          {builtIn.map((cat) => (
            <button
              key={cat.value}
              type="button"
              ref={value === cat.value ? activeRef : undefined}
              onMouseDown={keepFocus}
              onClick={() => pick(cat.value)}
              className={tabClasses(value === cat.value)}
            >
              {cat.label}
            </button>
          ))}

          {added.length > 0 && (
            <button
              type="button"
              ref={activeAdded ? activeRef : undefined}
              onMouseDown={keepFocus}
              onClick={() => setMoreOpen((open) => !open)}
              aria-expanded={moreOpen}
              title="More categories"
              className={`${tabClasses(Boolean(activeAdded))} inline-flex items-center gap-1`}
            >
              {activeAdded ? activeAdded.label : "More"}
              <ChevronDown
                className={`size-4 transition-transform ${moreOpen ? "rotate-180" : ""}`}
              />
            </button>
          )}
        </div>
        {actions}
      </div>

      {/* The added categories */}
      {moreOpen && added.length > 0 && (
        <div className="space-y-2 border-t px-2 py-2">
          {added.length >= SEARCH_FROM && (
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
              <Input
                type="text"
                placeholder="Search categories..."
                value={moreSearch}
                onChange={(e) => setMoreSearch(e.target.value)}
                onKeyDown={(e) => e.stopPropagation()}
                className="h-8 pl-9"
                aria-label="Search categories"
              />
            </div>
          )}
          <div className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto">
            {shownAdded.map((cat) => (
              <button
                key={cat.value}
                type="button"
                onMouseDown={keepFocus}
                onClick={() => pick(cat.value)}
                className={[
                  "rounded-full border px-3 py-1 text-sm transition-colors cursor-pointer whitespace-nowrap",
                  value === cat.value
                    ? "border-primary bg-primary text-primary-foreground"
                    : "hover:bg-muted",
                ].join(" ")}
              >
                {cat.label}
              </button>
            ))}
            {shownAdded.length === 0 && (
              <span className="px-1 text-sm text-muted-foreground">
                No categories match.
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default CategoryTabs;
