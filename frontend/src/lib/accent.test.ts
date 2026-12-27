import { describe, expect, it } from 'vitest'

import { THEME_PRESETS, accentCss, contrast, deriveAccent, resolveAccent, worstContrast } from './accent'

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

  it('carries no override for the house teal, and one rule per theme otherwise', () => {
    expect(accentCss('teal')).toBe('')
    const css = accentCss('indigo')
    expect(css).toContain('html:root{--primary:#818cf8;')
    expect(css).toContain('html:root.light{--primary:#4338ca;')
    expect(css).toContain('--brand-deep:#4338ca;')
  })

  it('falls back to teal for anything unknown', () => {
    expect(resolveAccent('nope')).toEqual(resolveAccent('teal'))
  })
})
