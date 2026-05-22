import type { ReactNode } from 'react';
import { LuEllipsisVertical } from 'react-icons/lu';

// Universal section-card primitive used by every block on the brief canvas
// (Objective, Budget, Audience, Competitor Context, Messaging, Channels,
// KPI, Timeline, Region). Matches Figma "Delivery V0.1" Flow rows 3-12 —
// label rail + dot + uppercase header + Canon/NLP meta + Saved pill +
// kebab, all inline at the top of the card.
//
// The 140px label-rail layout from the previous design is intentionally
// dropped: in the new design the card spans the full content width and
// the label sits inline with the meta + actions.

type Status = 'done' | 'required' | 'editing';

interface SectionCardProps {
  label: string;
  status: Status;
  source?: 'canon' | 'nlp';
  meta?: ReactNode;
  /**
   * RIAI-5033 — secondary meta line shown after the main `meta`,
   * separated by a bullet. Used for "Last edited by …" attribution
   * on done-state cards. TODO(RIAI-3656): replace the hardcoded
   * "Last edited by Amara O." callers with `brief.lastEditedBy`
   * once the backend emits it.
   */
  attribution?: string;
  saved?: boolean;
  onMenuClick?: () => void;
  /**
   * RIAI-4755 — fire when the user hovers or clicks anywhere on the card,
   * so the parent can promote this block as the "focused" one and swap the
   * right-rail Canon panel content. Optional — defaults to no-op.
   */
  onFocus?: () => void;
  children: ReactNode;
  className?: string;
}

const DOT: Record<Status, string> = {
  done: 'bg-emerald-500',
  required: 'bg-amber-500',
  editing: 'bg-ink-300',
};

export default function SectionCard({
  label,
  status,
  source,
  meta,
  attribution,
  saved,
  onMenuClick,
  onFocus,
  children,
  className = '',
}: SectionCardProps) {
  return (
    <section
      className={`bg-white border border-ink-100 rounded-xl px-6 py-5 ${className}`}
      onMouseEnter={onFocus}
      onClick={onFocus}
    >
      <header className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2 text-[12px] min-w-0">
          <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${DOT[status]}`} />
          <span className="font-semibold uppercase tracking-wider text-ink-900">{label}</span>
          {source === 'canon' && (
            <span className="ml-1 text-ink-400 text-[11px]">Canon</span>
          )}
          {source === 'nlp' && (
            <span className="ml-1 text-ink-400 text-[11px]">NLP</span>
          )}
          {meta && (
            <span className="ml-1 text-ink-400 text-[11px] truncate">{meta}</span>
          )}
          {attribution && (
            <>
              {meta && (
                <span className="ml-1 text-ink-400 text-[11px]" aria-hidden="true">
                  ·
                </span>
              )}
              <span className="ml-1 text-ink-400 text-[11px] truncate">{attribution}</span>
            </>
          )}
        </div>
        <div className="flex items-center gap-3 flex-shrink-0">
          {saved && <span className="text-[11px] text-ink-400">Saved</span>}
          <button
            type="button"
            onClick={onMenuClick}
            className="text-ink-400 hover:text-ink-700 transition"
            aria-label="More actions"
          >
            <LuEllipsisVertical size={16} strokeWidth={1.5} />
          </button>
        </div>
      </header>
      <div>{children}</div>
    </section>
  );
}

// Centred placeholder body for a block waiting on user input.
export function WaitingForInput({ onClick }: { onClick?: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      className="w-full flex flex-col items-center justify-center py-8 text-center transition rounded-lg disabled:cursor-default"
    >
      <p className="text-[13px] text-ink-700 font-medium">Waiting for input</p>
      <p className="text-[11px] text-ink-400 mt-1">Select to go into editing mode</p>
    </button>
  );
}
