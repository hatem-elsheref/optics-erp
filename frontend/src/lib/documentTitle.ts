import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

/** `<page> · <shop> · Nazzara` (نظّارة): what the tab, the history and a bookmark read. Empty parts are left out. */
export function documentTitle(app: string, ...parts: (string | null | undefined)[]): string {
  return [...parts.filter((part): part is string => Boolean(part)), app].join(' · ')
}

/** Keeps the tab title on the page in front (and its shop), in the current language. */
export function useDocumentTitle(page?: string | null, shop?: string | null) {
  const { t, i18n } = useTranslation()
  const app = t('app.name')
  useEffect(() => {
    document.title = documentTitle(app, page, shop)
  }, [app, page, shop, i18n.language])
}
