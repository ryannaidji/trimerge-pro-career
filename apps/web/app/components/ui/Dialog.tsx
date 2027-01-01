"use client";

// A modal window built on the native <dialog> element: focus is kept inside, Escape and the
// close button close it, and the page behind cannot be used. Clicking the dimmed backdrop closes
// it too. Used by the Profile page (About you, Profile settings, resume preview).
// Author: Ryan Naidji
import { useEffect, useRef } from "react";
import { X } from "lucide-react";

export default function Dialog({ open, onClose, title, children, wide = false }: {
  open: boolean; onClose: () => void; title: string; children: React.ReactNode; wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className={`tp-dialog${wide ? " tp-dialog--wide" : ""}`}
      aria-labelledby="tp-dialog-title"
      onClose={onClose}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      {open && (
        <div className="tp-dialog-box">
          <header className="tp-dialog-head">
            <h2 id="tp-dialog-title">{title}</h2>
            <button type="button" className="tp-dialog-close" onClick={onClose} aria-label="Close"><X size={22} aria-hidden="true" /></button>
          </header>
          <div className="tp-dialog-body">{children}</div>
        </div>
      )}
    </dialog>
  );
}
