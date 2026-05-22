import { useEffect, useRef, useState } from 'react';
import { LuChevronLeft, LuChevronRight } from 'react-icons/lu';

/**
 * Self-contained month-grid calendar picker matching Figma frame 19
 * (RIAI-4746 / RIAI-4963 Stream E). Pure JS — no date library.
 *
 * Value/onChange use ISO `YYYY-MM-DD` strings so callers can keep their
 * existing `timelineDraft.{launch,start,end}` shape. The trigger field
 * formatting (DD/MM/YYYY) is the caller's responsibility.
 */

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const DOW = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

const toIso = (y: number, m: number, d: number) =>
  `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

const parseIso = (s: string | undefined): Date | null => {
  if (!s) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
};

type CalendarPickerProps = {
  value: string | undefined;
  onChange: (iso: string) => void;
  onClose: () => void;
};

export function CalendarPicker({ value, onChange, onClose }: CalendarPickerProps) {
  const initial = parseIso(value) ?? new Date();
  const [view, setView] = useState({ y: initial.getFullYear(), m: initial.getMonth() });
  const [selected, setSelected] = useState<string | undefined>(value || undefined);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) onClose();
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [onClose]);

  const today = new Date();
  const todayIso = toIso(today.getFullYear(), today.getMonth(), today.getDate());
  const firstWeekday = new Date(view.y, view.m, 1).getDay();
  const daysInMonth = new Date(view.y, view.m + 1, 0).getDate();
  const daysInPrev = new Date(view.y, view.m, 0).getDate();

  const cells: Array<{ iso: string; day: number; inMonth: boolean }> = [];
  for (let i = firstWeekday - 1; i >= 0; i--) {
    const day = daysInPrev - i;
    const d = new Date(view.y, view.m - 1, day);
    cells.push({ iso: toIso(d.getFullYear(), d.getMonth(), day), day, inMonth: false });
  }
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({ iso: toIso(view.y, view.m, d), day: d, inMonth: true });
  }
  while (cells.length < 42) {
    const day = cells.length - (firstWeekday + daysInMonth) + 1;
    const d = new Date(view.y, view.m + 1, day);
    cells.push({ iso: toIso(d.getFullYear(), d.getMonth(), day), day, inMonth: false });
  }

  const prev = () => setView((v) => (v.m === 0 ? { y: v.y - 1, m: 11 } : { y: v.y, m: v.m - 1 }));
  const next = () => setView((v) => (v.m === 11 ? { y: v.y + 1, m: 0 } : { y: v.y, m: v.m + 1 }));

  return (
    <div
      ref={rootRef}
      className="absolute z-30 mt-2 w-[280px] rounded-xl border border-ink-200 bg-white p-3 shadow-lg"
    >
      <div className="flex items-center justify-between mb-2">
        <button
          type="button"
          onClick={prev}
          className="p-1 text-ink-700 hover:text-ink-900 rounded"
          aria-label="Previous month"
        >
          <LuChevronLeft size={16} />
        </button>
        <div className="text-sm font-medium text-ink-900">
          {MONTH_NAMES[view.m]} {view.y}
        </div>
        <button
          type="button"
          onClick={next}
          className="p-1 text-ink-700 hover:text-ink-900 rounded"
          aria-label="Next month"
        >
          <LuChevronRight size={16} />
        </button>
      </div>
      <div className="grid grid-cols-7 mb-1">
        {DOW.map((d, i) => (
          <div key={i} className="text-[10px] uppercase text-ink-400 text-center py-1">
            {d}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-y-1">
        {cells.map((c, i) => {
          const isSelected = selected === c.iso;
          const isToday = todayIso === c.iso;
          return (
            <button
              key={i}
              type="button"
              onClick={() => setSelected(c.iso)}
              className={[
                'h-8 w-8 mx-auto flex items-center justify-center rounded-full text-[12px] transition',
                isSelected
                  ? 'bg-ink-900 text-white'
                  : c.inMonth
                  ? 'text-ink-900 hover:bg-ink-100'
                  : 'text-ink-300 hover:bg-ink-50',
                isToday && !isSelected ? 'ring-1 ring-ink-400' : '',
              ].join(' ')}
            >
              {c.day}
            </button>
          );
        })}
      </div>
      <div className="flex items-center justify-end gap-3 mt-3 pt-2 border-t border-ink-100">
        <button
          type="button"
          onClick={onClose}
          className="text-[12px] text-ink-500 hover:text-ink-900 transition"
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={!selected}
          onClick={() => {
            if (selected) {
              onChange(selected);
              onClose();
            }
          }}
          className="px-4 py-1.5 bg-ink-900 text-white text-[12px] font-medium rounded-full hover:bg-ink-700 disabled:bg-ink-300 disabled:cursor-not-allowed transition"
        >
          Ok
        </button>
      </div>
    </div>
  );
}

export default CalendarPicker;
