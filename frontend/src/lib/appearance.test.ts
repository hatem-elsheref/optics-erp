import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  APPEARANCE_KEY,
  DEFAULT_APPEARANCE,
  getAppearance,
  initAppearance,
  parseAppearance,
  resetAppearance,
  setAppearance,
  syncAppearance,
  useAppearance,
} from './appearance'

const root = document.documentElement
const stored = () => JSON.parse(localStorage.getItem(APPEARANCE_KEY) ?? 'null') as unknown

/** A stand-in for the OS colour scheme that a test can flip. */
function fakeSystem(light: boolean) {
  const listeners = new Set<() => void>()
  const list = {
    get matches() {
      return light
    },
    media: '(prefers-color-scheme: light)',
    addEventListener: (_: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
  }
  vi.spyOn(window, 'matchMedia').mockImplementation(() => list as unknown as MediaQueryList)
  return (next: boolean) => {
    light = next
    listeners.forEach((listener) => listener())
  }
}

afterEach(() => vi.restoreAllMocks())

describe('appearance', () => {
  it('starts as the house look: dark, teal, normal sidebar, comfortable, 100%', () => {
    syncAppearance()
    expect(getAppearance()).toEqual(DEFAULT_APPEARANCE)
    expect(root.classList.contains('light')).toBe(false)
    expect(root.dataset.density).toBe('comfortable')
    expect(root.dataset.font).toBe('tajawal')
    expect(root.dataset.table).toBe('classic')
    expect(root.hasAttribute('data-zebra')).toBe(false)
    expect(document.getElementById('accent-css')).toBeNull()
  })

  it('keeps the table style and puts it on <html>', () => {
    setAppearance({ tableStyle: 'floating', tableZebra: true })
    expect(root.dataset.table).toBe('floating')
    expect(root.hasAttribute('data-zebra')).toBe(false)
    expect(stored()).toMatchObject({ tableStyle: 'floating', tableZebra: true, tableSticky: true })
  })

  it('applies a change to <html> at once and keeps it', () => {
    const { result } = renderHook(() => useAppearance())

    act(() => setAppearance({ mode: 'light', theme: 'violet', density: 'compact', textScale: 125, font: 'cairo' }))

    expect(result.current).toMatchObject({ mode: 'light', theme: 'violet', density: 'compact', textScale: 125 })
    expect(root.classList.contains('light')).toBe(true)
    expect(root.dataset.density).toBe('compact')
    expect(root.dataset.font).toBe('cairo')
    expect(root.style.getPropertyValue('--text-scale')).toBe('1.25')
    expect(document.getElementById('accent-css')?.textContent).toContain('#6d28d9')
    expect(localStorage.getItem('optics.accent-css')).toContain('#6d28d9')
    expect(stored()).toMatchObject({ mode: 'light', theme: 'violet', density: 'compact', textScale: 125 })
  })

  it('restores the defaults, the accent override included', () => {
    setAppearance({ mode: 'light', theme: '#ff0000', sideLook: 'brand', sideMode: 'hover' })

    resetAppearance()

    expect(getAppearance()).toEqual(DEFAULT_APPEARANCE)
    expect(root.classList.contains('light')).toBe(false)
    expect(document.getElementById('accent-css')).toBeNull()
    expect(localStorage.getItem('optics.accent-css')).toBeNull()
  })

  it('follows the operating system in system mode, live', () => {
    const flip = fakeSystem(false)
    const stop = initAppearance()

    setAppearance({ mode: 'system' })
    expect(root.classList.contains('light')).toBe(false)

    act(() => flip(true))
    expect(root.classList.contains('light')).toBe(true)

    // An explicit mode stops following.
    setAppearance({ mode: 'dark' })
    act(() => flip(true))
    expect(root.classList.contains('light')).toBe(false)
    stop()
  })

  it('reads what it stored, ignores nonsense and starts from the old keys', () => {
    expect(parseAppearance('{"mode":"pink","theme":"#12345","textScale":300,"sideMode":"hover"}')).toEqual({
      ...DEFAULT_APPEARANCE,
      sideMode: 'hover',
    })
    expect(parseAppearance('not json')).toEqual(DEFAULT_APPEARANCE)
    expect(parseAppearance('{"tableStyle":"cards","tableZebra":"yes","tableSticky":false}')).toEqual({
      ...DEFAULT_APPEARANCE,
      tableSticky: false,
    })
    // Amber was replaced (too close to the warning colour): a stored choice of it becomes fuchsia.
    expect(parseAppearance('{"theme":"amber"}').theme).toBe('fuchsia')
    expect(parseAppearance(null, { theme: 'light', rail: '1' })).toMatchObject({ mode: 'light', sideMode: 'rail' })

    localStorage.setItem(APPEARANCE_KEY, JSON.stringify({ ...DEFAULT_APPEARANCE, theme: '#ABCDEF' }))
    syncAppearance()
    expect(getAppearance().theme).toBe('#abcdef')
  })
})
