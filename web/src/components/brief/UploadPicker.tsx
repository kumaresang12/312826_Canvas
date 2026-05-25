import { LuMonitor, LuUpload, LuLink2 } from 'react-icons/lu';

// RIAI-3656 (Stream D) — Popover surfaced from the rich-text editor's 🔗
// toolbar button. Three choices matching Figma frame 19: From Canon
// (purple highlight on first entry), From device, From link.
//
// Backend stance: this is pure UI. All persistence is local — see
// UmpBriefEditPage attachment localStorage keys. TODO(RIAI-3656) for a
// real attachments API.

export type UploadSource = 'canon' | 'device' | 'link';

interface UploadPickerProps {
  onPick: (source: UploadSource) => void;
  onClose: () => void;
}

export function UploadPicker({ onPick, onClose }: UploadPickerProps) {
  return (
    <>
      {/* Click-away overlay (transparent — popover stays anchored visually). */}
      <div
        className="fixed inset-0 z-40"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="menu"
        aria-label="Attach reference"
        className="absolute z-50 mt-2 w-56 rounded-xl border border-ink-100 bg-white shadow-lg overflow-hidden"
      >
        <button
          type="button"
          role="menuitem"
          onClick={() => onPick('canon')}
          className="w-full flex items-center gap-3 px-3 py-2.5 text-left text-[13px] text-violet-700 bg-violet-50 hover:bg-violet-100 transition"
        >
          <LuUpload size={14} />
          <span className="font-medium">From Canon</span>
        </button>
        <button
          type="button"
          role="menuitem"
          onClick={() => onPick('device')}
          className="w-full flex items-center gap-3 px-3 py-2.5 text-left text-[13px] text-ink-900 hover:bg-ink-50 transition"
        >
          <LuMonitor size={14} />
          <span>From device</span>
        </button>
        <button
          type="button"
          role="menuitem"
          onClick={() => onPick('link')}
          className="w-full flex items-center gap-3 px-3 py-2.5 text-left text-[13px] text-ink-900 hover:bg-ink-50 transition"
        >
          <LuLink2 size={14} />
          <span>From link</span>
        </button>
      </div>
    </>
  );
}

export default UploadPicker;
