export function ComplianceTwinLegend({ generatedAt }: { generatedAt: string | undefined }) {
  const entries = [
    { color: 'bg-rose-400', label: 'Out of service' },
    { color: 'bg-red-400', label: 'Overdue / non-compliant' },
    { color: 'bg-amber-400', label: 'Due soon' },
    { color: 'bg-yellow-400', label: 'Warning' },
    { color: 'bg-emerald-400', label: 'Safe' },
    { color: 'bg-slate-500', label: 'No requirement' },
  ] as const
  return (
    <aside
      aria-label="Compliance mode legend"
      className="absolute bottom-16 left-3 z-20 rounded-md border border-white/12 bg-slate-950/78 p-3 shadow-xl backdrop-blur-sm sm:left-4"
    >
      <p className="font-mono text-[0.625rem] font-semibold tracking-[0.08em] text-slate-300 uppercase">
        Compliance mode
      </p>
      <ul className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5 text-[0.6875rem] text-slate-300">
        {entries.map((entry) => (
          <li className="flex items-center gap-2" key={entry.label}>
            <span aria-hidden="true" className={`size-2 rounded-full ${entry.color}`} />
            {entry.label}
          </li>
        ))}
      </ul>
      {generatedAt ? (
        <p className="mt-2 text-[0.625rem] text-slate-500">
          Snapshot{' '}
          {new Intl.DateTimeFormat(undefined, { timeStyle: 'short' }).format(new Date(generatedAt))}
        </p>
      ) : null}
    </aside>
  )
}
