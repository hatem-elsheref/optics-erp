import { SearchIcon, XIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

/** How long typing pauses before the list is asked again. */
export const SEARCH_DELAY = 300

type Props = {
  /** What the list is filtered by now (from the URL). */
  value: string
  /** Called once typing pauses, and at once on clear. */
  onChange: (value: string) => void
  /** Enter: the search is applied at once and the text handed over (a scanner sends Enter after a barcode). */
  onEnter?: (value: string) => void
  label: string
  placeholder?: string
  className?: string
}

/** A search box that asks the list again once typing pauses. Escape or the × clears it. */
export function SearchInput({ value, onChange, onEnter, label, placeholder, className }: Props) {
  const { t } = useTranslation()
  const [text, setText] = useState(value)
  const input = useRef<HTMLInputElement>(null)
  const latest = useRef(onChange)
  useEffect(() => {
    latest.current = onChange
  })

  // Cleared or changed from outside ("clear filters", back button): follow it.
  const [synced, setSynced] = useState(value)
  if (synced !== value) {
    setSynced(value)
    setText(value)
  }

  useEffect(() => {
    if (text.trim() === value) return
    const timer = setTimeout(() => latest.current(text.trim()), SEARCH_DELAY)
    return () => clearTimeout(timer)
  }, [text, value])

  const clear = () => {
    setText('')
    onChange('')
    input.current?.focus()
  }

  return (
    <search
      data-slot="search"
      className={cn('relative min-w-0 basis-full sm:max-w-72 sm:min-w-48 sm:flex-1 sm:basis-auto', className)}
    >
      <SearchIcon
        aria-hidden
        className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
      />
      <Input
        ref={input}
        type="search"
        aria-label={label}
        aria-keyshortcuts="/"
        placeholder={placeholder ?? label}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && onEnter && text.trim()) {
            event.preventDefault()
            onChange(text.trim())
            onEnter(text.trim())
          }
          if (event.key === 'Escape' && text) {
            event.preventDefault()
            clear()
          }
        }}
        className="h-9 ps-9 pe-9 [&::-webkit-search-cancel-button]:hidden"
      />
      {!text && (
        // The shortcut that reaches this box from anywhere on the page.
        <kbd
          aria-hidden
          className="pointer-events-none absolute end-2 top-1/2 hidden h-5 min-w-5 -translate-y-1/2 place-items-center rounded border bg-muted px-1 font-sans text-[0.6875rem] font-medium text-muted-foreground sm:grid [input:focus~&]:hidden"
        >
          /
        </kbd>
      )}
      {text && (
        <button
          type="button"
          onClick={clear}
          className="absolute end-1.5 top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <XIcon aria-hidden className="size-3.5" />
          <span className="sr-only">{t('list.clearSearch')}</span>
        </button>
      )}
    </search>
  )
}
