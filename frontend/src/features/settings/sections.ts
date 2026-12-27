import { LanguagesIcon, PaletteIcon, PanelLeftIcon, TypeIcon, UserIcon } from 'lucide-react'

/** The parts of Settings, in order. The first is where `/settings` opens on a wide screen. */
export const SECTIONS = [
  { id: 'appearance', icon: PaletteIcon, label: 'settings.nav.appearance', hint: 'settings.nav.appearanceHint' },
  { id: 'sidebar', icon: PanelLeftIcon, label: 'settings.nav.sidebar', hint: 'settings.nav.sidebarHint' },
  { id: 'display', icon: TypeIcon, label: 'settings.nav.display', hint: 'settings.nav.displayHint' },
  { id: 'language', icon: LanguagesIcon, label: 'settings.nav.language', hint: 'settings.nav.languageHint' },
  { id: 'account', icon: UserIcon, label: 'settings.nav.account', hint: 'settings.nav.accountHint' },
] as const

export type SectionId = (typeof SECTIONS)[number]['id']

export const sectionOf = (id: string | undefined) => SECTIONS.find((section) => section.id === id)
