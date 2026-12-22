export function Panel({ title, description, children, right, testId }) {
  return (
    <section className="rounded-xl border border-[#2E3548] bg-[#12151E] p-6" data-testid={testId}>
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="font-display text-lg font-semibold text-white">{title}</h3>
          {description && <p className="mt-1 text-sm text-slate-400">{description}</p>}
        </div>
        {right}
      </div>
      {children && <div className="mt-5">{children}</div>}
    </section>
  );
}

export function Field({ label, hint, children }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-medium uppercase tracking-wider text-slate-400">{label}</span>
      {children}
      {hint && <span className="block text-[11px] text-slate-500">{hint}</span>}
    </label>
  );
}

export function Row({ title, hint, children }) {
  return (
    <div className="flex items-center justify-between gap-6 border-b border-[#1f2433] py-4 last:border-0">
      <div>
        <div className="text-sm text-slate-100">{title}</div>
        {hint && <div className="mt-0.5 text-xs text-slate-500">{hint}</div>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}
