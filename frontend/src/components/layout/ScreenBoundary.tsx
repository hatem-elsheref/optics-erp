import { Component, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { RefreshCwIcon, TriangleAlertIcon } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'

function ScreenFailed() {
  const { t } = useTranslation()
  return (
    <EmptyState
      tone="danger"
      icon={TriangleAlertIcon}
      title={t('common.screenFailed')}
      // A whole reload: `lazy()` keeps a failed load for as long as the page lives.
      action={
        <Button onClick={() => window.location.reload()}>
          <RefreshCwIcon aria-hidden />
          {t('common.reload')}
        </Button>
      }
    />
  )
}

/** Keeps a screen that throws, or whose chunk cannot be fetched, inside the shell. Key it by path to reset it. */
export class ScreenBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  override render() {
    return this.state.failed ? <ScreenFailed /> : this.props.children
  }
}
