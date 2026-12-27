import { useId, type ReactNode } from 'react'

/** One block of settings: a title, a line about it, then its choices. Flat, on a hairline. */
export function Group({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="rounded-2xl border bg-card p-5">
      <h3 id={id} className="text-base font-bold">
        {title}
      </h3>
      {hint && <p className="mt-0.5 max-w-prose text-sm text-muted-foreground">{hint}</p>}
      <div className="mt-4">{children}</div>
    </section>
  )
}
