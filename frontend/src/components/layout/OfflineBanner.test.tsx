import { act, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

import ar from '@/i18n/ar.json'
import { renderApp } from '@/test/render'

import { OfflineBanner } from './OfflineBanner'

afterEach(() => void vi.restoreAllMocks())

it('says so while the browser is offline, and goes when it is back', async () => {
  const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
  renderApp(<OfflineBanner />)
  expect(screen.queryByText(ar.pwa.offline)).toBeNull()

  online.mockReturnValue(false)
  act(() => void window.dispatchEvent(new Event('offline')))
  expect(screen.getByText(ar.pwa.offline)).toBeTruthy()

  online.mockReturnValue(true)
  act(() => void window.dispatchEvent(new Event('online')))
  await vi.waitFor(() => expect(screen.queryByText(ar.pwa.offline)).toBeNull())
})
