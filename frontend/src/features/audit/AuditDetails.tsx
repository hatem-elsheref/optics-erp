import { useTranslation } from 'react-i18next'

import { cn } from '@/lib/utils'

import type { AuditEvent } from './api'
import { label, valueText } from './format'

type Props = { event: AuditEvent; branches: Map<string, string> }

const record = (value: unknown) =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null

/** Typed left to right, also in an Arabic page (`+20…` keeps its plus in front). */
const LATIN = new Set(['phone', 'username', 'ip'])

/** Lists compare as sets: the same branches in another order are no change. */
const same = (a: unknown, b: unknown) => {
  const norm = (value: unknown) =>
    Array.isArray(value) ? JSON.stringify([...value].map(String).sort()) : JSON.stringify(value ?? null)
  return norm(a) === norm(b)
}

/** What was recorded: field and value, or field, before and after with what changed lit and first. */
export function AuditDetails({ event, branches }: Props) {
  const { t, i18n } = useTranslation()
  const before = record(event.data.before)
  const after = record(event.data.after)
  const diff = Boolean(before && after)
  const columns = before && after ? [before, after] : [event.data]
  // The role's name says more than its id.
  const fields = [...new Set(columns.flatMap(Object.keys))].filter(
    (field) => field !== 'role_id' || !columns.some((column) => 'role' in column),
  )
  const changed = (field: string) => diff && !same(before![field], after![field])
  const ordered = diff ? [...fields.filter(changed), ...fields.filter((field) => !changed(field))] : fields
  const names = { t, language: i18n.language, branches }
  const fieldName = (field: string) =>
    // A failed sign-in records why, as an error code.
    field === 'code' && event.event === 'auth.login_failed'
      ? t('audit.reason')
      : label(t, `audit.fields.${field}`, field)

  return (
    <div className="flex flex-col gap-3">
      {event.reason && (
        <p className="rounded-lg border bg-muted/40 px-3 py-2 text-sm">
          <span className="font-semibold">{t('audit.reason')}:</span> {event.reason}
        </p>
      )}
      {ordered.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-bold">{t(diff ? 'audit.changes' : 'audit.recorded')}</h3>
          <div className="overflow-hidden rounded-xl border">
            <table className="w-full text-sm">
              {diff && (
                <thead className="bg-muted text-xs text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 text-start font-semibold">{t('audit.field')}</th>
                    <th className="px-3 py-2 text-start font-semibold">{t('audit.before')}</th>
                    <th className="px-3 py-2 text-start font-semibold">{t('audit.after')}</th>
                  </tr>
                </thead>
              )}
              <tbody className="divide-y">
                {ordered.map((field) => {
                  const lit = changed(field)
                  return (
                    <tr key={field} className={cn('align-top', diff && !lit && 'text-muted-foreground')}>
                      <th scope="row" className="w-1/3 px-3 py-2 text-start font-normal text-muted-foreground">
                        {fieldName(field)}
                      </th>
                      {columns.map((column, index) => (
                        <td
                          key={index}
                          className={cn(
                            'px-3 py-2 break-words',
                            lit &&
                              index === 0 &&
                              'bg-destructive/8 text-destructive line-through decoration-destructive/40',
                            lit && index === 1 && 'bg-success/10 font-semibold text-success',
                          )}
                        >
                          <bdi dir={LATIN.has(field) ? 'ltr' : undefined}>{valueText(field, column[field], names)}</bdi>
                          {lit && index === 1 && <span className="sr-only"> ({t('audit.changed')})</span>}
                        </td>
                      ))}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          {diff && <p className="text-xs text-muted-foreground">{t('audit.diffHint')}</p>}
        </div>
      )}
    </div>
  )
}
