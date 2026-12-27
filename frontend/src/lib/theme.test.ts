import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { getTheme, setTheme, toggleTheme, useTheme } from './theme'

describe('theme', () => {
  it('starts dark, and light puts the class on <html> and is remembered', () => {
    const { result } = renderHook(() => useTheme())
    expect(result.current).toBe('dark')

    act(() => toggleTheme())

    expect(result.current).toBe('light')
    expect(document.documentElement.classList.contains('light')).toBe(true)
    expect(JSON.parse(localStorage.getItem('optics.appearance')!)).toMatchObject({ mode: 'light' })

    act(() => setTheme('dark'))
    expect(getTheme()).toBe('dark')
    expect(document.documentElement.classList.contains('light')).toBe(false)
    expect(JSON.parse(localStorage.getItem('optics.appearance')!)).toMatchObject({ mode: 'dark' })
  })
})
