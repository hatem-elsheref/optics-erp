import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'

import { Kbd } from '@/components/ui/command'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { canAny, useAuth } from '@/lib/session'

import { GO_TO } from './shortcuts'
import { screenOf } from './useScreens'

type Props = { open: boolean; onOpenChange: (open: boolean) => void }

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)

/** `?`: every key the app answers to, the screens limited to the ones this person may open. */
export function ShortcutsDialog({ open, onOpenChange }: Props) {
  const { t } = useTranslation()
  const { can } = useAuth()
  const goTo = Object.values(GO_TO).filter(({ path }) => {
    const screen = screenOf(path)
    return screen && (screen.permission === null || canAny(can, screen.permission))
  })

  const general: { keys: string[]; label: string }[] = [
    { keys: [isMac ? '⌘' : 'Ctrl', 'K'], label: t('shortcuts.palette') },
    { keys: ['?'], label: t('shortcuts.help') },
    { keys: ['/'], label: t('shortcuts.search') },
    { keys: ['N'], label: t('shortcuts.newItem') },
    { keys: ['Esc'], label: t('shortcuts.close') },
  ]

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('shortcuts.title')}</DialogTitle>
          <DialogDescription>{t('shortcuts.description')}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-5 sm:grid-cols-2">
          <List title={t('shortcuts.general')} rows={general} />
          <List
            title={t('shortcuts.goTo')}
            rows={goTo.map(({ key, label }) => ({ keys: ['G', key], label: t(label) }))}
            then={t('shortcuts.then')}
          />
        </div>
      </DialogContent>
    </Dialog>
  )
}

function List({ title, rows, then }: { title: string; rows: { keys: string[]; label: string }[]; then?: string }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-xs font-bold text-muted-foreground">{title}</h3>
      <dl className="flex flex-col gap-1.5">
        {rows.map(({ keys, label }) => (
          <div key={label} className="flex items-center justify-between gap-3 text-sm">
            <dt>{label}</dt>
            <dd className="flex shrink-0 items-center gap-1" dir="ltr">
              {keys.map((key, index) => (
                <Fragment key={key}>
                  {index > 0 && then && <span className="text-xs text-muted-foreground">{then}</span>}
                  <Kbd>{key}</Kbd>
                </Fragment>
              ))}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
