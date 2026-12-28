import { useTranslation } from 'react-i18next'

import { resolveAccent } from '@/lib/accent'
import { HomeLayoutThumb } from '@/components/HomeLayoutThumb'
import { HOME_LAYOUTS, MODES, setAppearance, useAppearance, type Mode } from '@/lib/appearance'

import { ChoiceCards } from './ChoiceCards'
import { FontPicker } from './FontPicker'
import { Group } from './Group'
import { MiniApp } from './MiniApp'
import { TableStyleSection } from './TableStyleSection'
import { ThemePicker } from './ThemePicker'

/** Mode (dark, light, system), the theme colour, the font, the layout of Home and the table style. */
export function AppearanceSection() {
  const { t } = useTranslation()
  const { mode, theme, sideLook, homeLayout } = useAppearance()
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
      <Group title={t('homeLayout.title')} hint={t('homeLayout.hint')}>
        <ChoiceCards
          label={t('homeLayout.title')}
          value={homeLayout}
          onChange={(next) => setAppearance({ homeLayout: next })}
          className="sm:grid-cols-3 xl:grid-cols-5"
          choices={HOME_LAYOUTS.map((value) => ({
            value,
            label: t(`homeLayout.${value}`),
            hint: t(`homeLayout.${value}Hint`),
            preview: <HomeLayoutThumb layout={value} />,
          }))}
        />
      </Group>
      <TableStyleSection />
    </>
  )
}
