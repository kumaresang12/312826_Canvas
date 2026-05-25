import { LuFileText, LuX } from 'react-icons/lu';

// RIAI-3656 (Stream D) — Two render modes for attachments:
//
// - `chip`: small pill rendered below the editor body in editing mode
//   (frame 21 top row). Shows file icon + name + × to remove.
// - `card`: larger 2-up card rendered in done/saved state (frame 21
//   bottom). Placeholder rectangle + name + subtle source caption.
//
// TODO(RIAI-3656): replace static placeholder with real thumbnail when
// the attachments API ships.

export type AttachmentSource = 'canon' | 'device' | 'link';

export interface Attachment {
  id: string;
  name: string;
  source: AttachmentSource;
}

const sourceLabel: Record<AttachmentSource, string> = {
  canon: 'From Canon',
  device: 'From device',
  link: 'From link',
};

interface AttachmentChipProps {
  attachment: Attachment;
  variant: 'chip' | 'card';
  onRemove?: (id: string) => void;
}

export function AttachmentChip({ attachment, variant, onRemove }: AttachmentChipProps) {
  if (variant === 'chip') {
    return (
      <span className="inline-flex items-center gap-1.5 pl-2 pr-1 py-1 rounded-full bg-ink-50 border border-ink-100 text-[12px] text-ink-900 max-w-full">
        <LuFileText size={12} className="text-ink-500 shrink-0" />
        <span className="truncate max-w-[12rem]" title={attachment.name}>
          {attachment.name}
        </span>
        {onRemove && (
          <button
            type="button"
            onClick={() => onRemove(attachment.id)}
            className="ml-0.5 h-4 w-4 inline-flex items-center justify-center rounded-full text-ink-500 hover:bg-ink-200 hover:text-ink-900 transition"
            aria-label={`Remove ${attachment.name}`}
          >
            <LuX size={10} />
          </button>
        )}
      </span>
    );
  }

  // card variant (frame 21 bottom — done state, 2-up grid)
  return (
    <div className="rounded-lg border border-ink-100 bg-white p-3 flex flex-col gap-2 min-w-0">
      <div className="h-20 rounded-md bg-ink-50 border border-ink-100 flex items-center justify-center">
        <LuFileText size={28} className="text-ink-300" />
      </div>
      <div className="min-w-0">
        <p className="text-[12px] font-medium text-ink-900 truncate" title={attachment.name}>
          {attachment.name}
        </p>
        <p className="text-[10px] text-ink-500 mt-0.5">{sourceLabel[attachment.source]}</p>
      </div>
    </div>
  );
}

export default AttachmentChip;
