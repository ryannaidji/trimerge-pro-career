"use client";

// Filter pill with a styled menu, used by Browse jobs (docs/job-search-filters.md).
// Replaces native <select>s, whose open list cannot be styled. Keyboard support follows the
// WAI-ARIA "select-only combobox" pattern: Enter, Space or arrows open; arrows, Home and End
// move; Enter or Space picks; Escape closes; Tab closes and moves on. Clicking outside closes.
// Author: Ryan Naidji
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";

export type FilterOption = { value: string; label: string };

export default function FilterDropdown({ label, anyLabel, value, onChange, options, disabled, disabledHint }: {
  label: string;
  anyLabel: string;
  value: string;
  onChange: (value: string) => void;
  options: FilterOption[];
  disabled?: boolean;
  disabledHint?: string;
}) {
  const all: FilterOption[] = [{ value: "", label: anyLabel }, ...options];
  const selected = options.find((o) => o.value === value);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [alignRight, setAlignRight] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLUListElement>(null);
  const id = useId();

  // Close on a click outside
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!rootRef.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  // Keep the menu on screen: open it to the left when there is no room on the right
  useLayoutEffect(() => {
    if (!open || !menuRef.current || !rootRef.current) return;
    const left = rootRef.current.getBoundingClientRect().left;
    setAlignRight(left + menuRef.current.offsetWidth > window.innerWidth - 8);
    menuRef.current.scrollIntoView({ block: "nearest" });
  }, [open]);

  function openMenu() {
    setActive(Math.max(0, all.findIndex((o) => o.value === value)));
    setOpen(true);
  }

  function choose(index: number) {
    onChange(all[index]!.value);
    setOpen(false);
    buttonRef.current?.focus();
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) { e.preventDefault(); openMenu(); }
      return;
    }
    const last = all.length - 1;
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((i) => Math.min(i + 1, last)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((i) => Math.max(i - 1, 0)); }
    else if (e.key === "Home") { e.preventDefault(); setActive(0); }
    else if (e.key === "End") { e.preventDefault(); setActive(last); }
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); choose(active); }
    else if (e.key === "Escape") { e.preventDefault(); setOpen(false); }
    else if (e.key === "Tab") setOpen(false);
  }

  return (
    <div ref={rootRef} className="fd">
      <button
        ref={buttonRef}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${id}-menu`}
        aria-activedescendant={open ? `${id}-${active}` : undefined}
        aria-label={selected ? `${label}: ${selected.label}` : label}
        title={disabled ? disabledHint : undefined}
        className="fd-btn"
        data-active={!!selected}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : openMenu())}
        onKeyDown={onKeyDown}
      >
        <span>{selected ? selected.label : label}</span>
        <ChevronDown size={16} aria-hidden="true" className="fd-chevron" />
      </button>
      <ul ref={menuRef} id={`${id}-menu`} role="listbox" aria-label={label} className={`fd-menu${alignRight ? " fd-menu--right" : ""}`} hidden={!open}>
        {all.map((o, i) => (
          <li
            key={o.value || "any"}
            id={`${id}-${i}`}
            role="option"
            aria-selected={o.value === value}
            data-highlight={i === active}
            className="fd-option"
            onMouseDown={(e) => { e.preventDefault(); choose(i); }}
            onMouseEnter={() => setActive(i)}
          >
            <span>{o.label}</span>
            {o.value === value && <Check size={16} aria-hidden="true" />}
          </li>
        ))}
      </ul>
    </div>
  );
}
