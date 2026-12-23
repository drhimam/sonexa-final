export function Panel({ title, description, children, right, testId }) {
  return (
    <section className="min-w-0 rounded-xl border border-[#2E3548] bg-[#12151E] p-4 sm:p-6" data-testid={testId}>
      <div className="flex min-w-0 flex-col items-start gap-3 sm:flex-row sm:justify-between sm:gap-4">
        <div className="min-w-0">
          <h3 className="font-display text-lg font-semibold text-white">{title}</h3>
          {description && <p className="mt-1 break-words text-sm text-slate-400">{description}</p>}
        </div>
        {right && <div className="max-w-full shrink-0 sm:self-start">{right}</div>}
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
    <div className="flex min-w-0 flex-col gap-3 border-b border-[#1f2433] py-4 last:border-0 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      <div className="min-w-0">
        <div className="text-sm text-slate-100">{title}</div>
        {hint && <div className="mt-0.5 text-xs text-slate-500">{hint}</div>}
      </div>
      <div className="max-w-full shrink-0 self-end sm:self-auto">{children}</div>
    </div>
  );
}
