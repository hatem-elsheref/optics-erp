import { Component, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'

function ScreenFailed() {
  const { t } = useTranslation()
  return (
    <div className="flex flex-col items-start gap-3">
      <p role="alert">{t('common.screenFailed')}</p>
      {/* A whole reload: `lazy()` keeps a failed load for as long as the page lives. */}
      <Button onClick={() => window.location.reload()}>{t('common.reload')}</Button>
    </div>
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
