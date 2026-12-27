import { useTranslation } from 'react-i18next'

import { resolveAccent } from '@/lib/accent'
import { MODES, setAppearance, useAppearance, type Mode } from '@/lib/appearance'

import { ChoiceCards } from './ChoiceCards'
import { FontPicker } from './FontPicker'
import { Group } from './Group'
import { MiniApp } from './MiniApp'
import { ThemePicker } from './ThemePicker'

/** Mode (dark, light, system), the theme colour and the font. */
export function AppearanceSection() {
  const { t } = useTranslation()
  const { mode, theme, sideLook } = useAppearance()
  const accent = resolveAccent(theme)
  const picture = (scheme: 'dark' | 'light') => (
    <MiniApp look={sideLook} scheme={scheme} accent={{ primary: accent[scheme].primary, deep: accent.light.primary }} />
  )

  const preview = (value: Mode) =>
    value === 'system' ? (
      <span className="grid h-full grid-cols-2 gap-1">
        {picture('dark')}
        {picture('light')}
      </span>
    ) : (
      picture(value)
    )

  return (
    <>
      <Group title={t('settings.mode.title')} hint={t('settings.mode.hint')}>
        <ChoiceCards
          label={t('settings.mode.title')}
          value={mode}
          onChange={(next) => setAppearance({ mode: next })}
          className="sm:grid-cols-3 xl:grid-cols-3"
          choices={MODES.map((value) => ({ value, label: t(`settings.mode.${value}`), preview: preview(value) }))}
        />
      </Group>
      <Group title={t('settings.theme.title')} hint={t('settings.theme.hint')}>
        <ThemePicker />
      </Group>
      <Group title={t('settings.font.title')} hint={t('settings.font.hint')}>
        <FontPicker />
      </Group>
    </>
  )
}
