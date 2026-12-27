import { ArrowLeftIcon, ArrowRightIcon, InfoIcon, RotateCcwIcon } from 'lucide-react'
import type { ComponentType } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, useParams } from 'react-router'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { PageHeader } from '@/components/ui/page-header'
import { resetAppearance } from '@/lib/appearance'
import { useDesktop } from '@/lib/useMediaQuery'

import { AccountSection } from './AccountSection'
import { AppearanceSection } from './AppearanceSection'
import { DisplaySection } from './DisplaySection'
import { LanguageSection } from './LanguageSection'
import { SECTIONS, sectionOf, type SectionId } from './sections'
import { SettingsNav } from './SettingsNav'
import { SidebarSection } from './SidebarSection'

const CONTENT: Record<SectionId, ComponentType> = {
  appearance: AppearanceSection,
  sidebar: SidebarSection,
  display: DisplaySection,
  language: LanguageSection,
  account: AccountSection,
}

/**
 * Settings of this device: every choice applies at once and is kept in this browser (`@/lib/appearance`); the
 * language is the account's. Wide screens show the sections beside the open one; a phone lists them first.
 */
export function SettingsPage() {
  const { t, i18n } = useTranslation()
  const desktop = useDesktop()
  const { section: param } = useParams()
  const section = sectionOf(param)

  if (param !== undefined && !section) return <Navigate to="/settings" replace />

  const restore = () => {
    resetAppearance()
    toast.success(t('settings.restored'))
  }

  const header = (
    <PageHeader
      title={t('settings.title')}
      description={t('settings.description')}
      actions={
        <Button variant="outline" onClick={restore}>
          <RotateCcwIcon aria-hidden />
          {t('settings.restore')}
        </Button>
      }
    />
  )

  // Phone, no section yet: the list.
  if (!desktop && !section) {
    return (
      <div className="flex flex-col gap-5">
        {header}
        <SettingsNav stacked />
        <Note />
      </div>
    )
  }

  const open = section ?? SECTIONS[0]
  const Content = CONTENT[open.id]
  const Back = i18n.dir() === 'rtl' ? ArrowRightIcon : ArrowLeftIcon

  return (
    <div className="flex flex-col gap-6">
      {header}
      <div className="grid items-start gap-6 lg:grid-cols-[15rem_minmax(0,1fr)]">
        {desktop ? (
          <div className="sticky top-24">
            <SettingsNav current={open.id} />
          </div>
        ) : (
          <Link
            to="/settings"
            className="inline-flex items-center gap-1.5 justify-self-start text-sm font-semibold text-muted-foreground hover:text-foreground"
          >
            <Back aria-hidden className="size-4" />
            {t('settings.back')}
          </Link>
        )}
        <div className="flex min-w-0 flex-col gap-5">
          <h2 className="text-lg font-bold">{t(open.label)}</h2>
          <Content />
          <Note />
        </div>
      </div>
    </div>
  )
}

function Note() {
  const { t } = useTranslation()
  return (
    <p className="flex items-start gap-2 text-xs text-muted-foreground">
      <InfoIcon aria-hidden className="mt-0.5 size-3.5 shrink-0" />
      {t('settings.perDevice')}
    </p>
  )
}
