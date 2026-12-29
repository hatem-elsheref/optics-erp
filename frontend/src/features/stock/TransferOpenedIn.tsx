import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { DiscardDialog } from '@/components/DiscardDialog'
import { Button } from '@/components/ui/button'

type Props = { opened: string; live: string; dirty: boolean; onRestart: () => void }

/**
 * Shown once the switcher moved away from the branch the form was opened in: the transfer still leaves that one. Start
 * over opens an empty form for the live branch, asking first when something was typed or scanned.
 */
export function TransferOpenedIn({ opened, live, dirty, onRestart }: Props) {
  const { t } = useTranslation()
  const [asking, setAsking] = useState(false)

  return (
    <output className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border bg-warning/12 px-4 py-2.5 text-sm">
      <span className="flex-1 basis-60">{t('transfers.form.openedIn', { branch: `\u2068${opened}\u2069` })}</span>
      <Button type="button" variant="outline" size="sm" onClick={() => (dirty ? setAsking(true) : onRestart())}>
        {t('transfers.form.startOver', { branch: `\u2068${live}\u2069` })}
      </Button>
      {asking && (
        <DiscardDialog
          onKeep={() => setAsking(false)}
          onDiscard={() => {
            setAsking(false)
            onRestart()
          }}
        />
      )}
    </output>
  )
}
