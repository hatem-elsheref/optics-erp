import { useTranslation } from 'react-i18next'

import { SIDE_LOOKS, SIDE_MODES, setAppearance, useAppearance } from '@/lib/appearance'

import { ChoiceCards } from './ChoiceCards'
import { Group } from './Group'
import { MiniApp } from './MiniApp'

/** The sidebar's style and width. The width is also what the fold button at its foot switches. */
export function SidebarSection() {
  const { t } = useTranslation()
  const { sideLook, sideMode } = useAppearance()

  return (
    <>
      <Group title={t('settings.sideLook.title')} hint={t('settings.sideLook.hint')}>
        <ChoiceCards
          label={t('settings.sideLook.title')}
          value={sideLook}
          onChange={(next) => setAppearance({ sideLook: next })}
          choices={SIDE_LOOKS.map((look) => ({
            value: look,
            label: t(`settings.sideLook.${look}`),
            hint: t(`settings.sideLook.${look}Hint`),
            preview: <MiniApp look={look} mode={sideMode === 'normal' ? 'normal' : 'rail'} />,
          }))}
        />
      </Group>
      <Group title={t('settings.sideMode.title')} hint={t('settings.sideMode.hint')}>
        <ChoiceCards
          label={t('settings.sideMode.title')}
          value={sideMode}
          onChange={(next) => setAppearance({ sideMode: next })}
          className="sm:grid-cols-3 xl:grid-cols-3"
          choices={SIDE_MODES.map((mode) => ({
            value: mode,
            label: t(`settings.sideMode.${mode}`),
            hint: t(`settings.sideMode.${mode}Hint`),
            preview: <MiniApp look={sideLook} mode={mode} />,
          }))}
        />
      </Group>
    </>
  )
}
