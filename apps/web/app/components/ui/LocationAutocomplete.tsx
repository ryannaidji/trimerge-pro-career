"use client";

// "Where" box with US City / State suggestions (docs/job-search-filters.md).
// The first option is always "Your location" (browser position -> nearest city).
// WAI-ARIA combobox: arrow keys move through the list, Enter picks, Escape closes.
// Suggestions come from our API (bundled GeoNames list), never from a third party.
// Author: Ryan Naidji
import { useEffect, useId, useRef, useState } from "react";
import { LocateFixed } from "lucide-react";
import { API_URL } from "@/app/util/apiUrl";

type Suggestion = { label: string; type: "city" | "state" | "locate" };
const YOUR_LOCATION: Suggestion = { label: "Your location", type: "locate" };

export default function LocationAutocomplete({ value, onChange, onUseMyLocation, locating, placeholder, label }: {
  value: string;
  onChange: (value: string) => void;
  /** Called when "Your location" is picked; the page asks the browser and fills the box. */
  onUseMyLocation: () => void;
  locating?: boolean;
  placeholder?: string;
  label: string;
}) {
  const [items, setItems] = useState<Suggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const typed = useRef(false); // only suggest after the user types, not when the value is set by code
  const listId = useId();

  useEffect(() => {
    if (!typed.current) return;
    const q = value.trim();
    if (q.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetch(`${API_URL}/api/v1/public/locations?q=${encodeURIComponent(q)}`, { signal: controller.signal })
        .then((r) => (r.ok ? r.json() : { suggestions: [] }))
        .then((d: { suggestions?: Suggestion[] }) => {
          setItems(d.suggestions ?? []);
          setActive(-1);
          setOpen(true);
        })
        .catch(() => {});
    }, 150);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [value]);

  const options = [YOUR_LOCATION, ...(value.trim().length >= 2 ? items : [])];
  const show = open;

  function pick(s: Suggestion) {
    typed.current = false;
    setOpen(false);
    if (s.type === "locate") onUseMyLocation();
    else onChange(s.label);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((i) => (i + 1) % options.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setOpen(true);
      setActive((i) => (i <= 0 ? options.length - 1 : i - 1));
    } else if (e.key === "Enter" && show && active >= 0 && active < options.length) {
      e.preventDefault(); // pick the option instead of submitting the search
      pick(options[active]!);
    } else if (e.key === "Escape" && show) {
      e.preventDefault();
      setOpen(false);
    }
  }

  return (
    <div style={{ position: "relative", flex: 1, minWidth: 0 }}>
      <input
        type="text"
        role="combobox"
        aria-label={label}
        aria-autocomplete="list"
        aria-expanded={show}
        aria-controls={listId}
        aria-activedescendant={show && active >= 0 ? `${listId}-${active}` : undefined}
        autoComplete="off"
        placeholder={locating ? "Finding your location…" : placeholder}
        value={value}
        onChange={(e) => { typed.current = true; setOpen(true); onChange(e.target.value); }}
        onKeyDown={onKeyDown}
        onBlur={() => setOpen(false)}
        onFocus={() => { setActive(-1); setOpen(true); }}
        onClick={() => setOpen(true)}
      />
      <ul id={listId} role="listbox" aria-label={`${label} suggestions`} className="loc-list" hidden={!show}>
        {options.map((s, i) => (
          <li
            key={`${s.type}-${s.label}`}
            id={`${listId}-${i}`}
            role="option"
            aria-selected={i === active}
            className={`loc-option${s.type === "locate" ? " loc-option--locate" : ""}`}
            onMouseDown={(e) => { e.preventDefault(); pick(s); }}
            onMouseEnter={() => setActive(i)}
          >
            {s.type === "locate" && <LocateFixed size={16} aria-hidden="true" />}
            {s.label}
          </li>
        ))}
      </ul>
    </div>
  );
}
