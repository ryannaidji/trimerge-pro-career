"use client";
// Zero-dependency rich-text editor used by the job-post wizard.
import { useEffect, useRef, useState } from 'react';

// Toolbar button for the rich-text editor (module-level component, #63)
function ToolbarButton({ label, title, onAction }: { label: React.ReactNode; title: string; onAction: () => void }) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      onMouseDown={(e) => { e.preventDefault(); onAction(); }}
      // Keyboard activation (Enter/Space) fires click with detail 0; mouse is handled above
      onClick={(e) => { if (e.detail === 0) onAction(); }}
      style={{ padding: '0.22rem 0.5rem', borderRadius: '6px', border: '1px solid rgba(148,163,184,0.22)', background: 'white', color: '#475569', fontSize: '0.77rem', fontWeight: 600, cursor: 'pointer', lineHeight: 1.35, display: 'inline-flex', alignItems: 'center' }}
    >
      {label}
    </button>
  );
}

export function RichTextArea({
  value,
  onChange,
  placeholder,
  minHeight = 160,
}: {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  minHeight?: number;
}) {
  const editorRef = useRef<HTMLDivElement>(null);
  const valueRef = useRef(value);
  const [isEmpty, setIsEmpty] = useState(!value);

  // Populate on mount
  useEffect(() => {
    if (editorRef.current) {
      editorRef.current.innerHTML = value || '';
      valueRef.current = value;
      setIsEmpty(!value);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync when value changes externally (e.g. loading a draft or clearing the form)
  useEffect(() => {
    if (editorRef.current && value !== valueRef.current) {
      editorRef.current.innerHTML = value || '';
      valueRef.current = value;
      setIsEmpty(!value);
    }
  }, [value]);

  const exec = (cmd: string, arg?: string) => {
    editorRef.current?.focus();
    // execCommand is deprecated but is the only zero-dependency cross-browser approach
    document.execCommand(cmd, false, arg ?? undefined);
  };


  return (
    <div style={{ border: '1px solid rgba(148,163,184,0.25)', borderRadius: '10px', overflow: 'hidden', background: 'white' }}>
      {/* Toolbar */}
      <div style={{ display: 'flex', gap: '0.28rem', padding: '0.42rem 0.7rem', background: '#f1f5f9', borderBottom: '1px solid rgba(148,163,184,0.18)', flexWrap: 'wrap', alignItems: 'center' }}>
        <ToolbarButton label={<strong>B</strong>} title="Bold" onAction={() => exec('bold')} />
        <ToolbarButton label={<em style={{ fontStyle: 'italic' }}>I</em>} title="Italic" onAction={() => exec('italic')} />
        <ToolbarButton label={<u>U</u>} title="Underline" onAction={() => exec('underline')} />
        <div style={{ width: 1, height: 15, background: 'rgba(148,163,184,0.35)', margin: '0 0.1rem', flexShrink: 0 }} />
        <ToolbarButton label={'• Bullet list'} title="Bullet list" onAction={() => exec('insertUnorderedList')} />
        <ToolbarButton label={'1. Numbered'} title="Numbered list" onAction={() => exec('insertOrderedList')} />
        <div style={{ width: 1, height: 15, background: 'rgba(148,163,184,0.35)', margin: '0 0.1rem', flexShrink: 0 }} />
        <ToolbarButton label={'¶ Paragraph'} title="Paragraph block" onAction={() => exec('formatBlock', 'p')} />
        <ToolbarButton label={'✕ Clear'} title="Clear formatting" onAction={() => exec('removeFormat')} />
      </div>
      {/* Editable area with placeholder */}
      <div style={{ position: 'relative' }}>
        {isEmpty && placeholder && (
          <div style={{ position: 'absolute', top: '0.85rem', left: '1rem', color: '#64748b', pointerEvents: 'none', fontSize: '1rem', lineHeight: 1.6, zIndex: 0 }}>
            {placeholder}
          </div>
        )}
        <div
          ref={editorRef}
          contentEditable
          suppressContentEditableWarning
          className="rte-editor"
          onInput={(e) => {
            const el = e.target as HTMLDivElement;
            const html = el.innerHTML;
            const text = el.innerText?.trim() ?? '';
            const empty = !text || html === '<br>';
            valueRef.current = empty ? '' : html;
            setIsEmpty(empty);
            onChange(empty ? '' : html);
          }}
          style={{ minHeight, padding: '0.85rem 1rem', outline: 'none', fontFamily: 'inherit', fontSize: '1rem', lineHeight: 1.65, color: '#0f172a', background: 'white', position: 'relative', zIndex: 1 }}
        />
      </div>
    </div>
  );
}
