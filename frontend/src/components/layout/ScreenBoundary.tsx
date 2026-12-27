import { Component, type ReactNode } from 'react'

import { ScreenFailedPage } from '@/components/ErrorPages'

/** Keeps a screen that throws, or whose chunk cannot be fetched, inside the shell. Key it by path to reset it. */
export class ScreenBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  override render() {
    return this.state.failed ? <ScreenFailedPage /> : this.props.children
  }
}
