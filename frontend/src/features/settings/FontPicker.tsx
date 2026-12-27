import { useTranslation } from 'react-i18next'

import { FONTS, setAppearance, useAppearance, type Font } from '@/lib/appearance'

import { ChoiceCards } from './ChoiceCards'

const FAMILY: Record<Font, string> = { tajawal: "'Tajawal', sans-serif", cairo: "'Cairo', sans-serif" }

/** Tajawal (the house font) or Cairo, each shown in itself. */
export function FontPicker() {
  const { t } = useTranslation()
  const { font } = useAppearance()
  return (
    <ChoiceCards
      label={t('settings.font.title')}
      value={font}
      onChange={(next) => setAppearance({ font: next })}
      className="sm:grid-cols-2 xl:grid-cols-2"
      choices={FONTS.map((value) => ({
        value,
        label: t(`settings.font.${value}`),
        hint: t(`settings.font.${value}Hint`),
        preview: <Specimen font={value} />,
      }))}
    />
  )
}

function Specimen({ font }: { font: Font }) {
  return (
    <span
      style={{ fontFamily: FAMILY[font] }}
      className="flex h-full items-center justify-between gap-3 rounded-md border bg-card px-4"
    >
      <span className="text-3xl leading-none font-extrabold">أبجد</span>
      <span className="flex flex-col items-end leading-tight" dir="ltr">
        <span className="text-lg font-bold">Aa</span>
        <span className="text-xs text-muted-foreground tabular-nums">0123 456</span>
      </span>
    </span>
  )
}
