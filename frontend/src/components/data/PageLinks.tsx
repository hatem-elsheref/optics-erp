import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react'
import { motion } from 'motion/react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { quick } from '@/lib/motion'
import { pageSlots } from '@/lib/paging'
import { cn } from '@/lib/utils'

type Props = { current: number; last: number; go: (page: number) => void }

const cell =
  'grid h-8 min-w-8 place-items-center rounded-lg px-1.5 text-sm tabular-nums transition-colors duration-150 [&_svg]:size-4'
const quiet = 'text-foreground/75 hover:bg-muted hover:text-foreground'

/**
 * The page controls, one compact group: previous, the numbers (the first and last always, the current one with a
 * neighbour on each side), next. A gap is a "…" that opens a small "go to page" box. A phone shows previous,
 * "3 / 16" and next.
 */
export function PageLinks({ current, last, go }: Props) {
  const { t } = useTranslation()
  return (
    <ul className="flex items-center gap-0.5 rounded-xl border bg-background/40 p-0.5 light:bg-muted/40">
      <Arrow label={t('list.previousPage')} disabled={current === 1} onClick={() => go(current - 1)}>
        <ChevronLeftIcon aria-hidden className="rtl:rotate-180" />
      </Arrow>
      <li className="px-2 sm:hidden">
        <span className="sr-only">{t('list.pageOf', { page: current, last })}</span>
        <motion.span
          key={current}
          aria-hidden
          initial={{ opacity: 0.3 }}
          animate={{ opacity: 1 }}
          transition={quick}
          className="block text-sm text-muted-foreground tabular-nums"
        >
          <span className="font-bold text-foreground">{current}</span> / {last}
        </motion.span>
      </li>
      {pageSlots(current, last).map((slot, index) =>
        slot === 'gap' ? (
          <li key={`gap-${index}`} className="max-sm:hidden">
            <GoToPage last={last} go={go} />
          </li>
        ) : (
          <li key={slot} className="max-sm:hidden">
            <button
              type="button"
              onClick={() => go(slot)}
              aria-current={slot === current ? 'page' : undefined}
              aria-label={t('list.page', { page: slot })}
              className={cn(
                cell,
                slot === current
                  ? 'bg-primary/14 font-bold text-primary shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--primary)_22%,transparent)]'
                  : cn('font-medium', quiet),
              )}
            >
              {slot}
            </button>
          </li>
        ),
      )}
      <Arrow label={t('list.nextPage')} disabled={current === last} onClick={() => go(current + 1)}>
        <ChevronRightIcon aria-hidden className="rtl:rotate-180" />
      </Arrow>
    </ul>
  )
}

function Arrow(props: { label: string; disabled: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <li>
      <button
        type="button"
        aria-label={props.label}
        disabled={props.disabled}
        onClick={props.onClick}
        className={cn(cell, quiet, 'disabled:pointer-events-none disabled:opacity-30')}
      >
        {props.children}
      </button>
    </li>
  )
}

/** The "…" of a gap: a tiny box to type a page number and jump there (clamped to 1…last). */
function GoToPage({ last, go }: { last: number; go: (page: number) => void }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [value, setValue] = useState('')
  const submit = (event: FormEvent) => {
    event.preventDefault()
    const page = Number.parseInt(value, 10)
    if (!Number.isFinite(page)) return
    go(Math.min(last, Math.max(1, page)))
    setOpen(false)
    setValue('')
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        aria-label={t('list.goToPage')}
        className={cn(
          cell,
          'w-8 text-muted-foreground hover:bg-muted hover:text-foreground data-[state=open]:bg-muted',
        )}
      >
        …
      </PopoverTrigger>
      <PopoverContent side="top" align="center" className="w-56 p-3">
        <form onSubmit={submit} className="flex flex-col gap-2">
          <label htmlFor="go-to-page" className="text-xs font-medium text-muted-foreground">
            {t('list.goToPage')}
          </label>
          <div className="flex gap-2">
            <Input
              id="go-to-page"
              type="number"
              inputMode="numeric"
              value={value}
              placeholder={t('list.goToPageHint', { last })}
              onChange={(event) => setValue(event.target.value)}
              className="h-8 [appearance:textfield] tabular-nums [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
            />
            <Button type="submit" size="sm" className="h-8">
              {t('list.go')}
            </Button>
          </div>
        </form>
      </PopoverContent>
    </Popover>
  )
}
