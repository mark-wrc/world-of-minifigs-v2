import React, { useLayoutEffect, useRef, useState } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

// Show a search box in the "More" menu once it lists this many categories.
const SEARCH_FROM = 9;

// Room kept for the More tab on a single line. Its label is cut to fit, so the
// other tabs don't move when the picked category's name shows on it.
const MORE_WIDTH = 164;

// How many of the tabs fit on one line next to More. Measured on a hidden copy
// of the tabs, and again whenever the width changes.
const useFittingTabs = (enabled, tabs, hasMore) => {
  const boxRef = useRef(null);
  const measureRef = useRef(null);
  const [fitting, setFitting] = useState(tabs.length);
  const labels = tabs.map((t) => t.label).join("|");

  useLayoutEffect(() => {
    if (!enabled) return undefined;
    const box = boxRef.current;
    const measure = () => {
      const widths = [...measureRef.current.children].map((el) => el.offsetWidth);
      const room = box.clientWidth - 8; // the row's side padding
      const total = widths.reduce((sum, w) => sum + w, 0);
      if (!hasMore && total <= room) {
        setFitting(widths.length);
        return;
      }
      let used = MORE_WIDTH;
      let count = 0;
      while (count < widths.length && used + widths[count] <= room) {
        used += widths[count];
        count += 1;
      }
      setFitting(count);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
  }, [enabled, labels, hasMore]);

  return { boxRef, measureRef, fitting: enabled ? fitting : tabs.length };
};

const tabClasses = (active) =>
  [
    "shrink-0 whitespace-nowrap px-4 py-2 text-sm font-medium transition-colors cursor-pointer",
    active
      ? "border-b-2 border-primary text-primary"
      : "text-muted-foreground hover:text-foreground",
  ].join(" ");

// General Inventory category tabs: the built-in categories as tabs, and the
// ones admins added in a "More" drop-down menu (with a search box when there
// are many). While an added category is picked, the More tab shows its name and
// the menu ticks it. Used on General Inventory and in the add-on / flash sale
// pickers.
//
// - categories: [{ value, label, builtIn, itemCount? }]
// - value / onChange: the selected category value
// - activeRef: put on the active tab (the pickers scroll it into view)
// - rowClassName: extra classes for the tab row
// - singleLine: keep the tabs on one line; built-in tabs that don't fit move to
//   the top of the More menu (used in the pickers, which are narrower)
const CategoryTabs = ({
  categories,
  value,
  onChange,
  activeRef,
  rowClassName = "",
  singleLine = false,
}) => {
  const [moreOpen, setMoreOpen] = useState(false);
  const [moreSearch, setMoreSearch] = useState("");

  const builtIn = categories.filter((c) => c.builtIn);
  const added = categories.filter((c) => !c.builtIn);
  const { boxRef, measureRef, fitting } = useFittingTabs(
    singleLine,
    builtIn,
    added.length > 0,
  );
  const tabs = builtIn.slice(0, fitting);
  const inMore = [...builtIn.slice(fitting), ...added];
  const activeInMore = inMore.find((c) => c.value === value);

  const query = moreSearch.trim().toLowerCase();
  const shownInMore = query
    ? inMore.filter((c) => c.label.toLowerCase().includes(query))
    : inMore;

  const handleMoreOpenChange = (open) => {
    setMoreOpen(open);
    if (!open) setMoreSearch("");
  };

  // Typing stays in the search box (the menu and the pickers have their own
  // letter / arrow shortcuts); the down arrow moves into the list.
  const handleSearchKeyDown = (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      e.currentTarget
        .closest('[role="menu"]')
        ?.querySelector('[role="menuitem"]')
        ?.focus();
    }
    e.stopPropagation();
  };

  // Keep focus where it is (the pickers live inside a drop-down menu).
  const keepFocus = (e) => e.preventDefault();

  return (
    <div ref={boxRef} className="relative border-b">
      {singleLine && (
        <div
          ref={measureRef}
          aria-hidden="true"
          className="pointer-events-none invisible absolute flex h-0 w-0 overflow-hidden"
        >
          {builtIn.map((cat) => (
            <span key={cat.value} className={tabClasses(false)}>
              {cat.label}
            </span>
          ))}
        </div>
      )}
      <div
        className={`flex ${singleLine ? "" : "flex-wrap"} ${rowClassName}`}
      >
        {tabs.map((cat) => (
          <button
            key={cat.value}
            type="button"
            ref={value === cat.value ? activeRef : undefined}
            onMouseDown={keepFocus}
            onClick={() => onChange(cat.value)}
            className={tabClasses(value === cat.value)}
          >
            {cat.label}
          </button>
        ))}

        {inMore.length > 0 && (
          <DropdownMenu
            modal={false}
            open={moreOpen}
            onOpenChange={handleMoreOpenChange}
          >
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                ref={activeInMore ? activeRef : undefined}
                title={activeInMore ? activeInMore.label : "More categories"}
                className={`${tabClasses(Boolean(activeInMore))} inline-flex items-center gap-1`}
              >
                <span className={singleLine ? "max-w-28 truncate" : ""}>
                  {activeInMore ? activeInMore.label : "More"}
                </span>
                <ChevronDown
                  className={`size-4 shrink-0 transition-transform ${moreOpen ? "rotate-180" : ""}`}
                />
              </button>
            </DropdownMenuTrigger>

            {/* Built-in tabs that didn't fit, then the added categories */}
            <DropdownMenuContent
              align={singleLine ? "end" : "start"}
              sideOffset={6}
              collisionPadding={12}
              onKeyDown={(e) => e.stopPropagation()}
              className="w-64 overflow-hidden rounded-lg p-0 shadow-lg"
            >
              {inMore.length >= SEARCH_FROM && (
                <div className="relative border-b">
                  <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                  <Input
                    autoFocus
                    type="text"
                    placeholder="Search categories..."
                    value={moreSearch}
                    onChange={(e) => setMoreSearch(e.target.value)}
                    onKeyDown={handleSearchKeyDown}
                    className="h-10 border-0 bg-transparent pl-9 shadow-none focus-visible:ring-0"
                    aria-label="Search categories"
                  />
                </div>
              )}
              <div className="max-h-72 overflow-y-auto p-1.5">
                {shownInMore.map((cat) => {
                  const active = value === cat.value;
                  return (
                    <DropdownMenuItem
                      key={cat.value}
                      aria-current={active || undefined}
                      onSelect={() => onChange(cat.value)}
                      // Hovering must not take focus from the search box.
                      onPointerMove={(e) => e.preventDefault()}
                      onPointerLeave={(e) => e.preventDefault()}
                      className={`rounded-md px-2.5 py-2 hover:bg-muted focus:bg-muted focus:text-foreground dark:focus:text-foreground ${
                        active ? "font-medium" : ""
                      }`}
                    >
                      <Check
                        className={`text-primary ${active ? "" : "invisible"}`}
                      />
                      <span className="min-w-0 flex-1 truncate" title={cat.label}>
                        {cat.label}
                      </span>
                      {cat.itemCount !== undefined && (
                        <span className="text-xs font-normal tabular-nums text-muted-foreground">
                          {cat.itemCount}{" "}
                          {cat.itemCount === 1 ? "item" : "items"}
                        </span>
                      )}
                    </DropdownMenuItem>
                  );
                })}
                {shownInMore.length === 0 && (
                  <p className="px-2 py-6 text-center text-sm text-muted-foreground">
                    No categories match.
                  </p>
                )}
              </div>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </div>
  );
};

export default CategoryTabs;
