import type { ParseKeys } from 'i18next'
import { useTranslation } from 'react-i18next'

/** Holds a route until its screen is built. */
export function EmptyPage({ title }: { title: ParseKeys }) {
  const { t } = useTranslation()
  return <h1 className="text-2xl font-bold">{t(title) as string}</h1>
}
