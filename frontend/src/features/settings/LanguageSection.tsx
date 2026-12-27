import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Segmented } from '@/components/ui/segmented'
import type { Language } from '@/i18n'
import { cairoDay } from '@/lib/time'
import { useLanguageSwitch } from '@/lib/useLanguageSwitch'

import { Group } from './Group'

const clock = (language: string, now: Date) =>
  new Intl.DateTimeFormat(language === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', {
    timeZone: 'Africa/Cairo',
    hour: 'numeric',
    minute: '2-digit',
  }).format(now)

/** The language (saved on the account, as in the header) and how dates read. */
export function LanguageSection() {
  const { t } = useTranslation()
  const { language, change, pending } = useLanguageSwitch()
  const [now] = useState(() => new Date())

  return (
    <>
      <Group title={t('settings.language.title')} hint={t('settings.language.hint')}>
        <Segmented<Language>
          label={t('settings.language.title')}
          value={language}
          onChange={change}
          disabled={pending}
          options={[
            { value: 'ar', label: <span lang="ar">العربية</span> },
            { value: 'en', label: <span lang="en">English</span> },
          ]}
        />
      </Group>
      <Group title={t('settings.language.region')} hint={t('settings.language.regionHint')}>
        <dl className="grid gap-3 sm:grid-cols-3">
          <Fact term={t('settings.language.today')} value={cairoDay(language, now, true)} />
          <Fact term={t('settings.language.time')} value={clock(language, now)} />
          <Fact term={t('settings.language.zone')} value={t('settings.language.cairo')} />
        </dl>
      </Group>
    </>
  )
}

function Fact({ term, value }: { term: string; value: string }) {
  return (
    <div className="rounded-xl border bg-muted/40 px-4 py-3">
      <dt className="text-xs text-muted-foreground">{term}</dt>
      <dd className="mt-0.5 text-sm font-semibold">{value}</dd>
    </div>
  )
}
