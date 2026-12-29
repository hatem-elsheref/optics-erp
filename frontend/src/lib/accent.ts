/**
 * The theme colour (ported from Borshama's accent). A theme is one hue that this file turns into a pair: a bright
 * version for the dark theme and a deep one for the light theme, each at least 4.5:1 against every surface it sits
 * on, so teal-style text, links and focus rings stay readable. Surfaces stay the Kivo neutrals.
 */

/** `primary` is the accent as text, lines and small fills; `solid` (with `solidForeground`) fills the primary button. */
export type AccentVars = { primary: string; foreground: string; solid: string; solidForeground: string }
export type AccentPair = { dark: AccentVars; light: AccentVars }

/** The darkest surface accent text sits on in each theme (muted is the hover fill and the segmented track). */
export const SURFACES = {
  dark: ['#0c111d', '#161b26', '#1f242f'],
  light: ['#f5f6f8', '#ffffff', '#f2f4f7'],
} as const

const INK = '#0b1120'
const WHITE = '#ffffff'

export const isHex = (value: string): boolean => /^#[0-9a-fA-F]{6}$/.test(value)

function channels(hex: string): [number, number, number] {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number]
}

function toHex(rgb: number[]): string {
  return `#${rgb
    .map((v) =>
      Math.round(Math.min(255, Math.max(0, v)))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`
}

function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map((v) => {
    const s = v / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }) as [number, number, number]
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** WCAG contrast ratio, 1 to 21. */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number]
  return (hi + 0.05) / (lo + 0.05)
}

function mix(hex: string, towards: string, amount: number): string {
  const a = channels(hex)
  const b = channels(towards)
  return toHex(a.map((v, i) => v + (b[i]! - v) * amount))
}

/** Near-black or white, whichever reads better on this colour. */
export const readableOn = (hex: string): string => (contrast(hex, INK) >= contrast(hex, WHITE) ? INK : WHITE)

/** The lowest contrast of a colour against a theme's surfaces. */
export const worstContrast = (hex: string, theme: 'dark' | 'light'): number =>
  Math.min(...SURFACES[theme].map((surface) => contrast(hex, surface)))

/** Moves a colour toward `towards` until it reads at 4.5:1 on every surface of the theme. The hue is kept. */
function adjust(hex: string, theme: 'dark' | 'light'): string {
  const towards = theme === 'dark' ? WHITE : '#000000'
  let out = hex
  for (let step = 1; step <= 40 && worstContrast(out, theme) < 4.5; step++) out = mix(hex, towards, step / 40)
  return out
}

/** How far a filled button must stand from the page it sits on to read as the one primary action. */
export const SOLID_EMPHASIS = 3

/**
 * The fill of the primary button. In the light theme the deep colour already carries white text. In the dark theme the
 * bright accent (pastel, with near-black text) reads weak as a fill, so the button takes the hue part of the way to
 * the deep colour: the brightest step at which white text reads at 4.5:1, kept at least 3:1 from the page.
 */
function solidOf(dark: string, light: string): { dark: string; light: string } {
  let fill = dark
  for (let step = 1; step <= 40 && contrast(fill, WHITE) < 4.5; step++) fill = mix(dark, light, step / 40)
  // A pale deep colour (a custom one) may not get there: past it, toward black.
  for (let step = 1; step <= 40 && contrast(fill, WHITE) < 4.5; step++) fill = mix(light, '#000000', step / 40)
  return { dark: fill, light }
}

function pair(dark: string, light: string): AccentPair {
  const solid = solidOf(dark, light)
  return {
    dark: { primary: dark, foreground: readableOn(dark), solid: solid.dark, solidForeground: readableOn(solid.dark) },
    light: {
      primary: light,
      foreground: readableOn(light),
      solid: solid.light,
      solidForeground: readableOn(solid.light),
    },
  }
}

/** Any colour: a bright one for dark, a deep one for light. */
export const deriveAccent = (hex: string): AccentPair => pair(adjust(hex, 'dark'), adjust(hex, 'light'))

export type ThemePreset = { id: string; dark: string; light: string }

/** Hand-picked pairs, so the dark and light versions of one theme look like the same colour. Teal is the house one. */
export const THEME_PRESETS: readonly ThemePreset[] = [
  { id: 'teal', dark: '#2dd4bf', light: '#0f766e' },
  { id: 'ocean', dark: '#38bdf8', light: '#0369a1' },
  { id: 'indigo', dark: '#818cf8', light: '#4338ca' },
  { id: 'violet', dark: '#a78bfa', light: '#6d28d9' },
  { id: 'emerald', dark: '#34d399', light: '#047857' },
  // Not amber: it sat on top of the warning colour, so a warning badge stopped standing out.
  { id: 'fuchsia', dark: '#e879f9', light: '#a21caf' },
  { id: 'rose', dark: '#fb7185', light: '#be123c' },
  { id: 'slate', dark: '#cbd5e1', light: '#334155' },
]

export const DEFAULT_THEME = 'teal'

/** Presets that were replaced, and what a stored choice of them becomes. */
export const RENAMED_THEMES: Readonly<Record<string, string>> = { amber: 'fuchsia' }

export const isTheme = (value: unknown): value is string =>
  typeof value === 'string' && (isHex(value) || THEME_PRESETS.some((preset) => preset.id === value))

/** A preset id or a "#rrggbb" colour; anything else is the default. */
export function resolveAccent(theme: string): AccentPair {
  const preset = THEME_PRESETS.find((p) => p.id === theme)
  if (preset) return pair(preset.dark, preset.light)
  if (isHex(theme)) return deriveAccent(theme.toLowerCase())
  return resolveAccent(DEFAULT_THEME)
}

/**
 * The CSS that overrides the accent tokens, one rule per theme. Empty for the default, so a fresh browser carries no
 * override. `--brand-deep` backs surfaces with white text (the brand sidebar, the sign-in panel): the deep colour in
 * both themes, so they look the same in light and dark.
 */
export function accentCss(theme: string): string {
  if (theme === DEFAULT_THEME) return ''
  const { dark, light } = resolveAccent(theme)
  const block = (v: AccentVars) =>
    `--primary:${v.primary};--primary-foreground:${v.foreground};--primary-solid:${v.solid};` +
    `--primary-solid-foreground:${v.solidForeground};--ring:${v.primary};--brand-deep:${light.primary};`
  return `html:root{${block(dark)}}html:root.light{${block(light)}}`
}
