/**
 * How this browser looks (Settings): mode, theme colour, font, sidebar style and width, density, text size, the
 * layout of Home and the look of tables. Kept in
 * localStorage, not on the account, because the counter screen and the owner's phone need not match. Applied to
 * <html> (class `light`, `data-density`, `data-font`, `data-table`, `data-zebra`, `--text-scale`, an accent <style>), and before the first paint by the inline
 * script in index.html, which reads the same keys: keep the two in step.
 */
import { useSyncExternalStore } from 'react'

import { DEFAULT_THEME, RENAMED_THEMES, accentCss, isTheme } from './accent'

export type Mode = 'dark' | 'light' | 'system'
/** Surface, accent tint, solid deep accent, or always dark. */
export type SideLook = 'default' | 'tint' | 'brand' | 'dark'
/** Expanded, icon rail, or a rail that opens over the page on hover. */
export type SideMode = 'normal' | 'rail' | 'hover'
export type Density = 'comfortable' | 'compact'
export type TextScale = 90 | 100 | 110 | 125
/** Tajawal is the house font (owner, 2026-12-28); Cairo the alternative. Both self-hosted, Arabic and Latin. */
export type Font = 'tajawal' | 'cairo'
/** What Home looks like (owner, 2026-12-28): a written brief, the day on a time axis, a launcher, the branches, or the classic dashboard. */
export type HomeLayout = 'brief' | 'timeline' | 'launcher' | 'branches' | 'classic'
/** How lists draw (owner, 2026-12-28): one card with hairline rows, or each row a surface of its own. */
export type TableStyle = 'classic' | 'floating'

/** `theme` is a preset id (accent.ts) or a "#rrggbb" colour. */
export type Appearance = {
  mode: Mode
  theme: string
  sideLook: SideLook
  sideMode: SideMode
  density: Density
  textScale: TextScale
  font: Font
  homeLayout: HomeLayout
  tableStyle: TableStyle
  /** Every other row tinted; the classic style only. */
  tableZebra: boolean
  /** The header stays under the app bar while the rows scroll. */
  tableSticky: boolean
}

export const MODES: readonly Mode[] = ['dark', 'light', 'system']
export const SIDE_LOOKS: readonly SideLook[] = ['default', 'tint', 'brand', 'dark']
export const SIDE_MODES: readonly SideMode[] = ['normal', 'rail', 'hover']
export const DENSITIES: readonly Density[] = ['comfortable', 'compact']
export const TEXT_SCALES: readonly TextScale[] = [90, 100, 110, 125]
export const FONTS: readonly Font[] = ['tajawal', 'cairo']
export const HOME_LAYOUTS: readonly HomeLayout[] = ['brief', 'timeline', 'launcher', 'branches', 'classic']
export const TABLE_STYLES: readonly TableStyle[] = ['classic', 'floating']
/**
 * Tajawal reads about one step smaller than Cairo at the same size, so the whole interface is drawn that much larger
 * with it. Applied in index.css (`--font-scale` per `data-font`); kept here as the one place that names the numbers.
 */
export const FONT_SCALE: Record<Font, number> = { tajawal: 1.0625, cairo: 1 }

export const DEFAULT_APPEARANCE: Appearance = {
  mode: 'dark',
  theme: DEFAULT_THEME,
  sideLook: 'default',
  sideMode: 'normal',
  density: 'comfortable',
  textScale: 100,
  font: 'tajawal',
  homeLayout: 'brief',
  tableStyle: 'classic',
  tableZebra: false,
  tableSticky: true,
}

export const APPEARANCE_KEY = 'optics.appearance'
/** The accent CSS, kept ready for index.html. */
export const ACCENT_CSS_KEY = 'optics.accent-css'
/** Before Settings: the theme and the folded sidebar had keys of their own. Read once, as a starting point. */
const OLD_THEME_KEY = 'optics.theme'
const OLD_RAIL_KEY = 'optics.sidebar.rail'
const LIGHT_QUERY = '(prefers-color-scheme: light)'

const pick = <T>(list: readonly T[], value: unknown, fallback: T): T =>
  list.includes(value as T) ? (value as T) : fallback

const flag = (value: unknown, fallback: boolean) => (typeof value === 'boolean' ? value : fallback)

const renamed = (theme: unknown) =>
  typeof theme === 'string' && Object.hasOwn(RENAMED_THEMES, theme) ? RENAMED_THEMES[theme] : theme

export function parseAppearance(raw: string | null, legacy: { theme?: string | null; rail?: string | null } = {}) {
  let value: Partial<Record<keyof Appearance, unknown>> = {}
  try {
    value = raw ? (JSON.parse(raw) as typeof value) : { mode: legacy.theme, sideMode: legacy.rail === '1' && 'rail' }
  } catch {
    /* a broken value is the defaults */
  }
  const d = DEFAULT_APPEARANCE
  return {
    mode: pick(MODES, value.mode, d.mode),
    theme: isTheme(renamed(value.theme)) ? (renamed(value.theme) as string).toLowerCase() : d.theme,
    sideLook: pick(SIDE_LOOKS, value.sideLook, d.sideLook),
    sideMode: pick(SIDE_MODES, value.sideMode, d.sideMode),
    density: pick(DENSITIES, value.density, d.density),
    textScale: pick(TEXT_SCALES, value.textScale, d.textScale),
    font: pick(FONTS, value.font, d.font),
    homeLayout: pick(HOME_LAYOUTS, value.homeLayout, d.homeLayout),
    tableStyle: pick(TABLE_STYLES, value.tableStyle, d.tableStyle),
    tableZebra: flag(value.tableZebra, d.tableZebra),
    tableSticky: flag(value.tableSticky, d.tableSticky),
  } satisfies Appearance
}

function storage(): Storage | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

/** The stored look; the last parse is reused while the stored text is unchanged, so React sees one object. */
let cache: { raw: string | null; value: Appearance } | null = null
function read(): Appearance {
  const store = storage()
  const raw = store?.getItem(APPEARANCE_KEY) ?? null
  if (cache && cache.raw === raw) return cache.value
  const value = parseAppearance(raw, { theme: store?.getItem(OLD_THEME_KEY), rail: store?.getItem(OLD_RAIL_KEY) })
  cache = { raw, value }
  return value
}

const prefersLight = () => typeof window.matchMedia === 'function' && window.matchMedia(LIGHT_QUERY).matches

export const resolveMode = (mode: Mode, light = prefersLight()): 'dark' | 'light' =>
  mode === 'system' ? (light ? 'light' : 'dark') : mode

const listeners = new Set<() => void>()
const emit = () => listeners.forEach((listener) => listener())

function applyAccent(theme: string) {
  const css = accentCss(theme)
  let tag = document.getElementById('accent-css')
  if (!css) {
    tag?.remove()
    storage()?.removeItem(ACCENT_CSS_KEY)
    return
  }
  if (!tag) {
    tag = document.createElement('style')
    tag.id = 'accent-css'
    document.head.appendChild(tag)
  }
  tag.textContent = css
  try {
    storage()?.setItem(ACCENT_CSS_KEY, css)
  } catch {
    /* refused storage */
  }
}

/** Puts a look on <html>. */
function apply(look: Appearance) {
  const root = document.documentElement
  const mode = resolveMode(look.mode)
  root.classList.toggle('light', mode === 'light')
  root.dataset.density = look.density
  root.dataset.font = look.font
  root.dataset.table = look.tableStyle
  root.toggleAttribute('data-zebra', look.tableStyle === 'classic' && look.tableZebra)
  root.style.setProperty('--font-scale', String(FONT_SCALE[look.font]))
  root.style.setProperty('--text-scale', String(look.textScale / 100))
  document.querySelector('meta[name="color-scheme"]')?.setAttribute('content', mode)
  applyAccent(look.theme)
}

export const getAppearance = (): Appearance => read()

export function setAppearance(change: Partial<Appearance>): void {
  const next = { ...read(), ...change }
  const raw = JSON.stringify(next)
  try {
    storage()?.setItem(APPEARANCE_KEY, raw)
  } catch {
    /* refused storage: the look lasts as long as the tab */
  }
  cache = { raw: storage()?.getItem(APPEARANCE_KEY) ?? null, value: next }
  apply(next)
  emit()
}

/** Back to the house look (the language is not part of it). */
export const resetAppearance = () => setAppearance(DEFAULT_APPEARANCE)

/** Re-applies what is stored (startup, and tests after clearing storage). */
export function syncAppearance(): void {
  apply(read())
  emit()
}

/** Call once at startup: applies the stored look and makes "system" follow the OS while the app is open. */
export function initAppearance(): () => void {
  syncAppearance()
  if (typeof window.matchMedia !== 'function') return () => {}
  const query = window.matchMedia(LIGHT_QUERY)
  const onChange = () => {
    if (read().mode === 'system') syncAppearance()
  }
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

export function subscribeAppearance(listener: () => void) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

export const useAppearance = (): Appearance => useSyncExternalStore(subscribeAppearance, read)
