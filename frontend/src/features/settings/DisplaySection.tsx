import { useTranslation } from 'react-i18next'

import { Segmented } from '@/components/ui/segmented'
import { DENSITIES, TEXT_SCALES, setAppearance, useAppearance, type Density, type TextScale } from '@/lib/appearance'
import { cn } from '@/lib/utils'

import { ChoiceCards } from './ChoiceCards'
import { Group } from './Group'

/** Density and text size: how much fits on a screen, and how large it reads. */
export function DisplaySection() {
  const { t } = useTranslation()
  const { density, textScale } = useAppearance()

  return (
    <>
      <Group title={t('settings.density.title')} hint={t('settings.density.hint')}>
        <ChoiceCards
          label={t('settings.density.title')}
          value={density}
          onChange={(next) => setAppearance({ density: next })}
          className="sm:grid-cols-2 xl:grid-cols-2"
          choices={DENSITIES.map((value) => ({
            value,
            label: t(`settings.density.${value}`),
            hint: t(`settings.density.${value}Hint`),
            preview: <Rows density={value} />,
          }))}
        />
      </Group>
      <Group title={t('settings.text.title')} hint={t('settings.text.hint')}>
        <Segmented<`${TextScale}`>
          label={t('settings.text.title')}
          value={`${textScale}`}
          onChange={(value) => setAppearance({ textScale: Number(value) as TextScale })}
          options={TEXT_SCALES.map((scale) => ({
            value: `${scale}` as `${TextScale}`,
            label: t(`settings.text.s${scale}`),
          }))}
        />
        <p className="mt-4 rounded-xl border bg-muted/40 px-4 py-3 text-base">
          <bdi>{t('settings.text.sample')}</bdi>
        </p>
      </Group>
    </>
  )
}

/** A table in miniature, with the row height of the density. */
function Rows({ density }: { density: Density }) {
  const compact = density === 'compact'
  return (
    <span className="flex h-full flex-col overflow-hidden rounded-md border bg-card">
      <span className={cn('shrink-0 bg-muted', compact ? 'h-2.5' : 'h-3.5')} />
      {[0, 1, 2, 3, 4].map((i) => (
        <span key={i} className={cn('flex shrink-0 items-center gap-2 border-t px-2', compact ? 'h-2.5' : 'h-4')}>
          <span className="h-1 w-1/3 rounded-sm bg-foreground/25" />
          <span className="ms-auto h-1 w-1/6 rounded-sm bg-muted-foreground/30" />
        </span>
      ))}
    </span>
  )
}
