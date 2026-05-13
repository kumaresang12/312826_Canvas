interface SectionLabelProps {
  label: string;
  status?: 'complete' | 'active' | 'pending';
  hint?: string;
  source?: 'canon_enriched' | 'nlp_extracted';
}

export default function SectionLabel({ label, status = 'pending', hint, source }: SectionLabelProps) {
  const dotColor =
    status === 'complete' ? 'bg-emerald-500' : status === 'active' ? 'bg-amber-500' : 'bg-ink-300';
  return (
    <div className="flex flex-col gap-1 pt-2">
      <div className="flex items-center gap-2">
        <div className={`w-1.5 h-1.5 rounded-full ${dotColor}`} />
        <span className="text-sm font-medium text-ink-900">{label}</span>
      </div>
      {hint && <span className="text-[11px] text-ink-400 ml-3.5">{hint}</span>}
      {source === 'canon_enriched' && (
        <span className="ml-3.5 inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 w-fit">
          Canon
        </span>
      )}
      {source === 'nlp_extracted' && (
        <span className="ml-3.5 inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-violet-50 text-violet-700 border border-violet-200 w-fit">
          NLP
        </span>
      )}
    </div>
  );
}
