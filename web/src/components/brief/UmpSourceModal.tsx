import { useState } from 'react';
import { LuFileText, LuX } from 'react-icons/lu';

// RIAI-3656 (Stream D) — Centered "UMP Source" modal opened from the
// UploadPicker's "From Canon" choice. Matches Figma frame 20: title +
// source list with checkboxes + Add button bottom-right.
//
// Demo rows are static — TODO(RIAI-3656) to swap for real Canon search.

export interface UmpSourceRow {
  id: string;
  name: string;
}

const DEMO_SOURCES: UmpSourceRow[] = [
  { id: 'brand1-guidelines', name: 'Brand 1 - Brand Guidelines.pdf' },
  { id: 'being-2025-insights', name: 'Being Campaign 2025 Marketing Insights Summary' },
  { id: 'being-creative-brief', name: 'Being Campaign Creative Brief' },
];

interface UmpSourceModalProps {
  onAdd: (rows: UmpSourceRow[]) => void;
  onClose: () => void;
}

export function UmpSourceModal({ onAdd, onClose }: UmpSourceModalProps) {
  const [checked, setChecked] = useState<Record<string, boolean>>({});

  const toggle = (id: string) =>
    setChecked((c) => ({ ...c, [id]: !c[id] }));

  const selectedRows = DEMO_SOURCES.filter((r) => checked[r.id]);
  const canAdd = selectedRows.length > 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink-900/40 px-4"
      role="dialog"
      aria-modal="true"
      aria-label="UMP Source"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg rounded-2xl bg-white shadow-xl border border-ink-100">
        <div className="flex items-start justify-between px-6 pt-5 pb-4 border-b border-ink-100">
          <div>
            <h2 className="text-[16px] font-semibold text-ink-900">UMP Source</h2>
            <p className="text-[12px] text-ink-500 mt-0.5">
              Pick references from Canon to attach to this section.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-ink-500 hover:text-ink-900 transition"
            aria-label="Close"
          >
            <LuX size={18} />
          </button>
        </div>

        <div className="px-6 py-4">
          <p className="text-[11px] uppercase tracking-wide text-ink-500 mb-2">
            Source
          </p>
          <ul className="divide-y divide-ink-100 border border-ink-100 rounded-lg overflow-hidden">
            {DEMO_SOURCES.map((row) => (
              <li key={row.id}>
                <label className="flex items-center gap-3 px-3 py-2.5 hover:bg-ink-50 cursor-pointer transition">
                  <input
                    type="checkbox"
                    checked={!!checked[row.id]}
                    onChange={() => toggle(row.id)}
                    className="h-4 w-4 rounded border-ink-300 text-ink-900 focus:ring-ink-900"
                  />
                  <LuFileText size={16} className="text-ink-500 shrink-0" />
                  <span className="text-[13px] text-ink-900 truncate">{row.name}</span>
                </label>
              </li>
            ))}
          </ul>
        </div>

        <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-ink-100">
          <button
            type="button"
            onClick={onClose}
            className="text-[12px] text-ink-500 hover:text-ink-900 transition"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              if (!canAdd) return;
              onAdd(selectedRows);
            }}
            disabled={!canAdd}
            className="px-4 py-1.5 bg-ink-900 text-white text-[12px] font-medium rounded-full hover:bg-ink-700 disabled:bg-ink-300 disabled:cursor-not-allowed transition"
          >
            Add
          </button>
        </div>
      </div>
    </div>
  );
}

export default UmpSourceModal;
