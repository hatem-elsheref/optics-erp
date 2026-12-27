import type { LucideIcon } from 'lucide-react'
import { useId, type ReactNode } from 'react'

type Props = { icon: LucideIcon; title: string; description?: string; children: ReactNode }

/** One block of settings: an icon, a title and a line about it, then its controls. */
export function SettingsCard({ icon: Icon, title, description, children }: Props) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="rounded-2xl border bg-card">
      <header className="flex items-start gap-3 border-b px-5 py-4">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-muted text-muted-foreground">
          <Icon aria-hidden className="size-[18px]" strokeWidth={1.9} />
        </span>
        <div className="min-w-0">
          <h2 id={id} className="text-base font-bold">
            {title}
          </h2>
          {description && <p className="text-sm text-muted-foreground">{description}</p>}
        </div>
      </header>
      <div className="px-5 py-5">{children}</div>
    </section>
  )
}

/** Two to three exclusive choices as pressed buttons (each its own button, so a test or a screen reader names it). */
export function ChoiceRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <fieldset className="flex flex-wrap items-center justify-between gap-3">
      <legend className="sr-only">{label}</legend>
      <span aria-hidden className="text-sm font-semibold">
        {label}
      </span>
      <div className="inline-flex gap-0.5 rounded-lg border bg-muted p-0.5">{children}</div>
    </fieldset>
  )
}

export const choiceClass =
  'inline-flex h-8 items-center gap-1.5 rounded-md px-3.5 text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground aria-pressed:bg-card aria-pressed:text-foreground aria-pressed:shadow-sm aria-pressed:ring-1 aria-pressed:ring-border focus-visible:outline-2 focus-visible:outline-ring aria-disabled:opacity-60 [&_svg]:size-4'
