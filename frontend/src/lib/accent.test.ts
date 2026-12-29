import { describe, expect, it } from 'vitest'

import {
  SOLID_EMPHASIS,
  SURFACES,
  THEME_PRESETS,
  accentCss,
  contrast,
  deriveAccent,
  resolveAccent,
  worstContrast,
} from './accent'

describe('theme colours', () => {
  it.each(THEME_PRESETS.map((preset) => preset.id))('%s reads at 4.5:1 or more in both themes', (id) => {
    const { dark, light } = resolveAccent(id)
    expect(worstContrast(dark.primary, 'dark')).toBeGreaterThanOrEqual(4.5)
    expect(worstContrast(light.primary, 'light')).toBeGreaterThanOrEqual(4.5)
    // Text on the colour (the primary button) too.
    expect(contrast(dark.primary, dark.foreground)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(light.primary, light.foreground)).toBeGreaterThanOrEqual(4.5)
    // The deep colour carries white text (brand sidebar, sign-in panel).
    expect(contrast(light.primary, '#ffffff')).toBeGreaterThanOrEqual(4.5)
  })

  it.each(['#ffff00', '#000080', '#808080', '#ff0000', '#00ff00'])('makes %s readable in both themes', (hex) => {
    const { dark, light } = deriveAccent(hex)
    expect(worstContrast(dark.primary, 'dark')).toBeGreaterThanOrEqual(4.5)
    expect(worstContrast(light.primary, 'light')).toBeGreaterThanOrEqual(4.5)
    expect(contrast(dark.primary, dark.foreground)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(light.primary, light.foreground)).toBeGreaterThanOrEqual(4.5)
  })

  it.each([...THEME_PRESETS.map((preset) => preset.id), '#ffff00', '#c4b5fd', '#000080', '#808080', '#fafafa'])(
    '%s gives a primary button with white text at 4.5:1 that stands out from the page in both themes',
    (theme) => {
      const { dark, light } = theme.startsWith('#') ? deriveAccent(theme) : resolveAccent(theme)
      for (const [mode, vars] of [
        ['dark', dark],
        ['light', light],
      ] as const) {
        expect(contrast(vars.solid, vars.solidForeground)).toBeGreaterThanOrEqual(4.5)
        expect(vars.solidForeground).toBe('#ffffff')
        expect(Math.min(...SURFACES[mode].map((surface) => contrast(vars.solid, surface)))).toBeGreaterThanOrEqual(
          mode === 'dark' ? SOLID_EMPHASIS : 1,
        )
      }
    },
  )

  it('carries no override for the house teal, and one rule per theme otherwise', () => {
    expect(accentCss('teal')).toBe('')
    const css = accentCss('indigo')
    expect(css).toContain('html:root{--primary:#818cf8;')
    expect(css).toContain('html:root.light{--primary:#4338ca;')
    expect(css).toContain('--brand-deep:#4338ca;')
    expect(css).toMatch(/html:root\{[^}]*--primary-solid:#[0-9a-f]{6};--primary-solid-foreground:#ffffff;/)
  })

  it('falls back to teal for anything unknown', () => {
    expect(resolveAccent('nope')).toEqual(resolveAccent('teal'))
  })
})

/** Hue in degrees of a "#rrggbb" colour. */
function hue(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number]
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  if (max === min) return 0
  const d = max - min
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return (h * 60 + 360) % 360
}

describe('theme presets and the status colours', () => {
  // index.css: --warning in dark and light.
  const WARNING = { dark: '#fdb022', light: '#b54708' }

  it.each(THEME_PRESETS.filter((preset) => preset.id !== 'slate').map((preset) => preset.id))(
    '%s stays clear of the warning hue, so warning badges stand out',
    (id) => {
      const preset = THEME_PRESETS.find((p) => p.id === id)!
      for (const mode of ['dark', 'light'] as const) {
        const apart = Math.abs(hue(preset[mode]) - hue(WARNING[mode]))
        expect(Math.min(apart, 360 - apart)).toBeGreaterThanOrEqual(30)
      }
    },
  )
})
