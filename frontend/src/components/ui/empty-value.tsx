import { useTranslation } from 'react-i18next'

/**
 * A value that was not given: nothing to see (a dash reads as a minus, above all on black-and-white paper), only
 * "empty" for a screen reader.
 */
export function EmptyValue() {
  const { t } = useTranslation()
  return <span className="sr-only">{t('common.empty')}</span>
}
