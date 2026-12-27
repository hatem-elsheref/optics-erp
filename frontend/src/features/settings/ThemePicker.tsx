import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Input } from '@/components/ui/input'
import { DEFAULT_THEME, THEME_PRESETS, isHex, resolveAccent } from '@/lib/accent'
import { setAppearance, useAppearance } from '@/lib/appearance'
import { useTheme } from '@/lib/theme'

import { ChoiceCards } from './ChoiceCards'
import { MiniApp } from './MiniApp'

const CUSTOM = 'custom'
const START = '#2563eb'

/** The curated themes as pictures, plus "your own colour" with a picker and a code field. */
export function ThemePicker() {
  const { t } = useTranslation()
  const { theme, sideLook } = useAppearance()
  const scheme = useTheme()
  const custom = isHex(theme)
  const [draft, setDraft] = useState(custom ? theme : START)
  const valid = isHex(draft)

  const picture = (id: string) => {
    const pair = resolveAccent(id)
    return <MiniApp look={sideLook} accent={{ primary: pair[scheme].primary, deep: pair.light.primary }} />
  }

  const choices = [
    ...THEME_PRESETS.map(({ id }) => ({
      value: id,
      label: t(`settings.theme.${id}` as 'settings.theme.teal'),
      hint: id === DEFAULT_THEME ? t('settings.theme.default') : undefined,
      preview: picture(id),
    })),
    {
      value: CUSTOM,
      label: t('settings.theme.custom'),
      preview: custom ? (
        picture(theme)
      ) : (
        <span className="block h-full rounded-md bg-[conic-gradient(from_90deg,#f87171,#fbbf24,#34d399,#38bdf8,#a78bfa,#f472b6,#f87171)] opacity-80" />
      ),
    },
  ]

  const pick = (value: string) => {
    if (!isHex(value)) return
    setDraft(value)
    setAppearance({ theme: value.toLowerCase() })
  }
  const derived = custom ? resolveAccent(theme) : null

  return (
    <>
      <ChoiceCards
        label={t('settings.theme.title')}
        value={custom ? CUSTOM : theme}
        onChange={(value) => (value === CUSTOM ? pick(valid ? draft : START) : setAppearance({ theme: value }))}
        choices={choices}
        className="xl:grid-cols-3 2xl:grid-cols-5"
      />
      {custom && (
        <div className="mt-4 flex flex-wrap items-end gap-3 rounded-xl border border-dashed p-4">
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            {t('settings.theme.pick')}
            <input
              type="color"
              value={valid ? draft : START}
              onChange={(event) => pick(event.target.value)}
              className="h-(--control-h) w-20 cursor-pointer rounded-lg border border-input bg-card p-1"
            />
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            {t('settings.theme.hex')}
            <Input
              dir="ltr"
              value={draft}
              placeholder={t('placeholders.hex')}
              maxLength={7}
              spellCheck={false}
              aria-invalid={!valid}
              className="w-32 font-mono"
              onChange={(event) => {
                const value = event.target.value.startsWith('#') ? event.target.value : `#${event.target.value}`
                setDraft(value)
                if (isHex(value)) setAppearance({ theme: value.toLowerCase() })
              }}
            />
          </label>
          {derived && (
            <p className="max-w-sm pb-2 text-xs text-muted-foreground">
              {t('settings.theme.adjusted', { dark: derived.dark.primary, light: derived.light.primary })}
            </p>
          )}
        </div>
      )}
    </>
  )
}
