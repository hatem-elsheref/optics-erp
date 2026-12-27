import { CheckIcon, CopyIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Hint } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'

/** How long the tick stays after copying. */
const SHOWN = 1500

/**
 * A small button that copies a value (a phone, a username, a reference) and says "copied" for a moment, also to
 * screen readers. Named after what it copies.
 */
export function CopyButton({ value, label, className }: { value: string; label: string; className?: string }) {
  const { t } = useTranslation()
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => setCopied(false), SHOWN)
    return () => window.clearTimeout(timer)
  }, [copied])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
    } catch {
      /* refused (no permission, insecure page): nothing to say beyond the unchanged icon */
    }
  }

  const name = t('copy.label', { what: label })
  return (
    <Hint label={copied ? t('copy.copied') : name}>
      <button
        type="button"
        aria-label={name}
        onClick={() => void copy()}
        className={cn(
          'inline-grid size-7 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground print:hidden',
          copied && 'text-success hover:text-success',
          className,
        )}
      >
        {copied ? <CheckIcon aria-hidden className="size-3.5" /> : <CopyIcon aria-hidden className="size-3.5" />}
        <output className="sr-only">{copied ? t('copy.copied') : ''}</output>
      </button>
    </Hint>
  )
}
