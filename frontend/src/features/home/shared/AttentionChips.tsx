import { ArrowLeftIcon } from 'lucide-react'
import { motion } from 'motion/react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { rowEnter } from '@/lib/motion'
import { useAuth } from '@/lib/session'
import { cn } from '@/lib/utils'

import type { Attention } from '../api'
import { ATTENTION_KINDS, knownAttention, type KnownAttention } from './attention'

/** The words of an attention item, as the classic list says them. */
function useAttentionText() {
  const { t } = useTranslation()
  return (item: KnownAttention) => {
    const { days = 0, count = 0, active = 0, max = 0 } = item.params
    return t(`home.attention.${item.code}`, { days, n: count, active, max })
  }
}

const chip = 'inline-flex h-9 items-center gap-2 rounded-full border px-3.5 text-sm font-medium tabular-nums'

/** What needs attention as a row of pills, each going to its fix; the warnings tinted, the rest quiet. */
export function AttentionChips({ items, className }: { items: Attention[]; className?: string }) {
  const { t } = useTranslation()
  const { can } = useAuth()
  const text = useAttentionText()
  const shown = knownAttention(items)
  if (shown.length === 0) return null

  return (
    <ul aria-label={t('home.attention.title')} className={cn('flex flex-wrap gap-2', className)}>
      {shown.map((item, index) => {
        const kind = ATTENTION_KINDS[item.code]
        const Icon = kind.icon
        const look = kind.warning
          ? 'border-warning/35 bg-warning/10 text-warning'
          : 'border-border bg-card text-foreground'
        const body = (
          <>
            <Icon aria-hidden className="size-4 shrink-0" strokeWidth={1.9} />
            <span>{text(item)}</span>
          </>
        )
        return (
          <motion.li key={item.code} {...rowEnter(index)}>
            {kind.fix && can(kind.fix.permission) ? (
              <Link
                to={kind.fix.to}
                className={cn(chip, look, 'group outline-none transition-colors hover:border-current')}
              >
                {body}
                <ArrowLeftIcon aria-hidden className="size-3.5 opacity-70 ltr:rotate-180" />
              </Link>
            ) : (
              <span className={cn(chip, kind.warning ? look : 'border-dashed border-border text-muted-foreground')}>
                {body}
              </span>
            )}
          </motion.li>
        )
      })}
    </ul>
  )
}
