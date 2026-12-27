import { useTranslation } from 'react-i18next'

import { label, valueText } from './format'
import type { AuditEvent } from './api'

type Props = { event: AuditEvent; branches: Map<string, string> }

const record = (value: unknown) =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null

/** What was recorded: field and value, or field, before and after. */
export function AuditDetails({ event, branches }: Props) {
  const { t, i18n } = useTranslation()
  const before = record(event.data.before)
  const after = record(event.data.after)
  const columns = before && after ? [before, after] : [event.data]
  // The role's name says more than its id.
  const fields = [...new Set(columns.flatMap(Object.keys))].filter(
    (field) => field !== 'role_id' || !columns.some((column) => 'role' in column),
  )
  const names = { t, language: i18n.language, branches }

  return (
    <div className="flex flex-col gap-2">
      {event.reason && (
        <p>
          {t('audit.reason')}: {event.reason}
        </p>
      )}
      {fields.length > 0 && (
        <table className="w-fit text-sm">
          {columns.length === 2 && (
            <thead>
              <tr className="text-muted-foreground">
                <th className="pe-6 text-start font-semibold">{t('audit.field')}</th>
                <th className="pe-6 text-start font-semibold">{t('audit.before')}</th>
                <th className="text-start font-semibold">{t('audit.after')}</th>
              </tr>
            </thead>
          )}
          <tbody>
            {fields.map((field) => (
              <tr key={field} className="align-top">
                <th scope="row" className="pe-6 py-0.5 text-start font-normal text-muted-foreground">
                  {/* A failed sign-in records why, as an error code. */}
                  {field === 'code' && event.event === 'auth.login_failed'
                    ? t('audit.reason')
                    : label(t, `audit.fields.${field}`, field)}
                </th>
                {columns.map((column, index) => (
                  <td key={index} className="pe-6 py-0.5">
                    <bdi>{valueText(field, column[field], names)}</bdi>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}
