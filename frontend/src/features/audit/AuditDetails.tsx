import { useTranslation } from 'react-i18next'

import { CopyButton } from '@/components/CopyButton'
import { cn } from '@/lib/utils'

import type { AuditEvent } from './api'
import { label, recordedRole, valueText } from './format'

type Props = { event: AuditEvent; branches: Map<string, string> }

const record = (value: unknown) =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null

/** Typed left to right, also in an Arabic page (`+20…` keeps its plus in front). */
const LATIN = new Set(['phone', 'username', 'ip'])
/** Values someone may want to paste elsewhere. */
const COPYABLE = new Set(['phone', 'username', 'ip'])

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
  // The role's name says more than its id; its slug only names a starter role in the UI language.
  const fields = [...new Set(columns.flatMap(Object.keys))].filter(
    (field) => field !== 'role_slug' && (field !== 'role_id' || !columns.some((column) => 'role' in column)),
  )
  const isRoleName = (field: string) => field === 'role' || (field === 'name' && event.event.startsWith('role.'))
  const shown = (field: string, column: Record<string, unknown>) =>
    isRoleName(field) && typeof column[field] === 'string' && column[field] !== ''
      ? recordedRole(column[field], column, event.data, t)
      : valueText(field, column[field], names)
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
          <span className="font-medium">{t('audit.reason')}:</span> {event.reason}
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
                    <th className="px-3 py-2 text-start font-medium">{t('audit.field')}</th>
                    <th className="px-3 py-2 text-start font-medium">{t('audit.before')}</th>
                    <th className="px-3 py-2 text-start font-medium">{t('audit.after')}</th>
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
                            lit && index === 1 && 'bg-success/10 font-medium text-success',
                          )}
                        >
                          <span className="inline-flex max-w-full items-center gap-1">
                            <bdi dir={LATIN.has(field) ? 'ltr' : undefined}>{shown(field, column)}</bdi>
                            {COPYABLE.has(field) && typeof column[field] === 'string' && column[field] !== '' && (
                              <CopyButton value={column[field]} label={fieldName(field)} className="-my-1" />
                            )}
                          </span>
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
