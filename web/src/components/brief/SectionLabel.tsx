interface SectionLabelProps {
  label: string;
  status?: 'complete' | 'active' | 'pending';
  hint?: string;
}

export default function SectionLabel({ label, status = 'pending', hint }: SectionLabelProps) {
  const dotColor =
    status === 'complete' ? 'bg-emerald-500' : status === 'active' ? 'bg-amber-500' : 'bg-ink-300';
  return (
    <div className="flex flex-col gap-1 pt-2">
      <div className="flex items-center gap-2">
        <div className={`w-1.5 h-1.5 rounded-full ${dotColor}`} />
        <span className="text-sm font-medium text-ink-900">{label}</span>
      </div>
      {hint && <span className="text-[11px] text-ink-400 ml-3.5">{hint}</span>}
    </div>
  );
}
