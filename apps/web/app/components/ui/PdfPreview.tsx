"use client";

// Shows a PDF as plain pages (PDF.js draws each page on a canvas), so there is no viewer toolbar
// or side panel, in every browser. Used for the resume on the Profile page: a first-page
// thumbnail in the card (`thumbnail`) and every page in the full preview.
// See docs/simplified-candidate-pages.md. Author: Ryan Naidji
import { useEffect, useRef, useState } from "react";

const MAX_PAGES = 10;

export default function PdfPreview({ data, label, thumbnail = false }: { data: ArrayBuffer; label: string; thumbnail?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const container = box.current;
    if (!container) return;
    let cancelled = false;
    let destroy: (() => void) | undefined;

    (async () => {
      try {
        // Legacy build: the standard build needs very recent browser features
        // (Map.getOrInsertComputed, Math.sumPrecise) that older Chrome and Safari lack
        const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
        // One worker for the whole app, bundled with the site (CSP: worker from 'self')
        if (!pdfjs.GlobalWorkerOptions.workerPort) {
          pdfjs.GlobalWorkerOptions.workerPort = new Worker(new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url), { type: "module" });
        }
        // PDF.js takes ownership of the buffer it is given: pass a copy
        const task = pdfjs.getDocument({ data: data.slice(0) });
        destroy = () => void task.destroy();
        const doc = await task.promise;
        if (cancelled) return;
        container.replaceChildren();
        const width = container.clientWidth - (thumbnail ? 0 : 24);
        const ratio = window.devicePixelRatio || 1;
        const pages = thumbnail ? 1 : Math.min(doc.numPages, MAX_PAGES);
        for (let n = 1; n <= pages; n++) {
          const page = await doc.getPage(n);
          if (cancelled) return;
          const base = page.getViewport({ scale: 1 });
          const viewport = page.getViewport({ scale: (width / base.width) * ratio });
          const canvas = document.createElement("canvas");
          canvas.width = Math.floor(viewport.width);
          canvas.height = Math.floor(viewport.height);
          canvas.style.width = `${Math.floor(viewport.width / ratio)}px`;
          canvas.setAttribute("aria-hidden", "true");
          container.appendChild(canvas);
          await page.render({ canvas, canvasContext: canvas.getContext("2d")!, viewport }).promise;
        }
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();

    return () => {
      cancelled = true;
      destroy?.();
    };
  }, [data, thumbnail]);

  if (failed) {
    return <div className="pf-preview pf-preview--empty"><p role="alert">Could not show the preview. Download your resume to open it.</p></div>;
  }
  // The thumbnail is a picture inside a button; the full preview scrolls, so it can be reached with the keyboard
  if (thumbnail) return <div ref={box} className="pv-thumb" aria-hidden="true" />;
  return <div ref={box} className="pf-preview pf-preview--pages" role="region" aria-label={label} tabIndex={0} />;
}
