import { Component, Suspense, type ReactNode } from 'react'
import { toast } from 'sonner'

import i18n from '@/i18n'

/** A piece whose file cannot be fetched is left out, said once, and the screen under it stays. */
class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  override componentDidCatch() {
    toast.error(i18n.t('errors.network'))
  }

  override render() {
    return this.state.failed ? null : this.props.children
  }
}

/** For what is not on the first paint (a dialog, a panel): loaded when first drawn, nothing shown meanwhile. */
export function Deferred({ children, fallback = null }: { children: ReactNode; fallback?: ReactNode }) {
  return (
    <Boundary>
      <Suspense fallback={fallback}>{children}</Suspense>
    </Boundary>
  )
}
