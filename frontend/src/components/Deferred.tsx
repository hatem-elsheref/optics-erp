import { Component, Suspense, type ReactNode } from 'react'
import { toast } from 'sonner'

import i18n from '@/i18n'

/** What the browsers and Vite say when a lazy file does not come. */
const UNFETCHED = /dynamically imported module|Importing a module script failed|Unable to preload CSS/i

type Props = {
  children: ReactNode
  /** Called instead of the message, for whatever went wrong: for a piece the person cannot do without. */
  onFail?: () => void
}

class Boundary extends Component<Props, { error: Error | null }> {
  override state: { error: Error | null } = { error: null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  override componentDidCatch(error: Error) {
    if (this.props.onFail) this.props.onFail()
    else if (UNFETCHED.test(error.message)) toast.error(i18n.t('errors.network'))
  }

  override render() {
    const { error } = this.state
    if (!error) return this.props.children
    // A fault in the piece itself belongs to the screen's boundary, which says the screen failed.
    if (!this.props.onFail && !UNFETCHED.test(error.message)) throw error
    return null
  }
}

/**
 * For what is not on the first paint (a dialog, a panel): loaded when first drawn, nothing shown meanwhile. A file
 * that cannot be fetched leaves the piece out, said once, and the screen under it stays. A screen's own content takes
 * a plain `Suspense` instead.
 */
export function Deferred({ children, onFail, fallback = null }: Props & { fallback?: ReactNode }) {
  return (
    <Boundary onFail={onFail}>
      <Suspense fallback={fallback}>{children}</Suspense>
    </Boundary>
  )
}
