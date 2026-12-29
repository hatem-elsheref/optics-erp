import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { DiscardDialog } from '@/components/DiscardDialog'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/lib/session'

type Props = {
  /** The branch the form writes to. */
  branchId: string
  /** What the form does there, with `{{branch}}` already filled. */
  message: (branch: string) => string
  /** Something typed or scanned: Start over asks first. */
  dirty: boolean
  /** A save or send in flight: Start over waits for it. */
  busy?: boolean
  /** Opens an empty form for the live branch; left out where the form belongs to its document's branch. */
  onRestart?: () => void
}

const isolate = (text: string) => `\u2068${text}\u2069`

/**
 * Shown once the switcher moved away from the branch a form was opened in: the form still writes there. Nothing is
 * shown while they are the same.
 */
export function OpenedInBanner({ branchId, message, dirty, busy = false, onRestart }: Props) {
  const { t } = useTranslation()
  const { me, activeBranch } = useAuth()
  const [asking, setAsking] = useState(false)
  if (!activeBranch || activeBranch.id === branchId) return null
  const opened = me.branches.find((branch) => branch.id === branchId)?.name ?? ''

  const restart = () => {
    if (busy) return
    if (dirty) setAsking(true)
    else onRestart?.()
  }

  return (
    <output className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border bg-warning/12 px-4 py-2.5 text-sm">
      <span className="flex-1 basis-60">{message(isolate(opened))}</span>
      {onRestart && (
        <Button type="button" variant="outline" size="sm" aria-disabled={busy || undefined} onClick={restart}>
          {t('common.startOver', { branch: isolate(activeBranch.name) })}
        </Button>
      )}
      {asking && (
        <DiscardDialog
          onKeep={() => setAsking(false)}
          onDiscard={() => {
            setAsking(false)
            onRestart?.()
          }}
        />
      )}
    </output>
  )
}
