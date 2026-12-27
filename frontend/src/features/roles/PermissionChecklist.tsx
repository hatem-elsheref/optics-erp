import { useId, type Ref } from 'react'
import { useTranslation } from 'react-i18next'

import { errorMessage } from '@/api/errors'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { RowsSkeleton } from '@/components/ui/skeleton'

import { useRoleAccess, type Lock } from './access'
import { usePermissionCatalogue } from './hooks'

type Props = {
  value: string[]
  onChange: (value: string[]) => void
  /** Set: nothing can be changed. */
  lock: Lock
  /** Already translated. */
  error?: string
  /** Takes the focus when the server refuses the permissions. */
  ref: Ref<HTMLFieldSetElement>
}

/** The permissions, grouped as the catalogue groups them. What the person does not hold cannot be ticked. */
export function PermissionChecklist({ value, onChange, lock, error, ref }: Props) {
  const { t } = useTranslation()
  const { holds } = useRoleAccess()
  const catalogue = usePermissionCatalogue()
  const id = useId()
  // Someone who only reads roles can change nothing anyway, so the reason per line would be noise.
  const explain = lock === null || lock === 'beyond'

  return (
    <fieldset
      ref={ref}
      tabIndex={-1}
      aria-describedby={error ? `${id}-error` : undefined}
      className="flex flex-col gap-3 outline-none"
    >
      <legend className="mb-3 text-sm font-bold">{t('roles.permissions')}</legend>
      {catalogue.isPending && <RowsSkeleton rows={3} rowClass="h-24" />}
      {catalogue.isError && (
        <div className="flex flex-wrap items-center gap-3">
          <p role="alert">{errorMessage(catalogue.error)}</p>
          <Button variant="outline" onClick={() => void catalogue.refetch()}>
            {t('common.retry')}
          </Button>
        </div>
      )}
      {Object.entries(catalogue.data ?? {}).map(([group, permissions]) => (
        <fieldset key={group} className="rounded-xl border bg-card/50">
          <legend className="sr-only">{t(`permissionGroups.${group}` as never, { defaultValue: group })}</legend>
          <div aria-hidden className="flex items-center justify-between gap-3 border-b px-4 py-2.5">
            <span className="text-sm font-semibold">
              {t(`permissionGroups.${group}` as never, { defaultValue: group })}
            </span>
            <span className="text-xs text-muted-foreground tabular-nums">
              {t('roles.selected', {
                count: permissions.filter((p) => value.includes(p) || value.includes('*')).length,
                total: permissions.length,
              })}
            </span>
          </div>
          <div className="flex flex-col divide-y">
            {permissions.map((permission) => {
              const box = `${id}-${permission}`
              const hint = explain && !holds(permission) ? `${box}-hint` : undefined
              return (
                <div key={permission} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5">
                  <Checkbox
                    id={box}
                    aria-describedby={hint}
                    disabled={lock !== null || !holds(permission)}
                    checked={value.includes(permission) || value.includes('*')}
                    onCheckedChange={(checked) =>
                      onChange(checked === true ? [...value, permission] : value.filter((held) => held !== permission))
                    }
                  />
                  <Label htmlFor={box} className="flex-1 font-normal">
                    {t(`permissions.${permission}` as never, { defaultValue: permission })}
                  </Label>
                  {hint && (
                    <span id={hint} className="text-xs text-muted-foreground">
                      {t('roles.notYours')}
                    </span>
                  )}
                </div>
              )
            })}
          </div>
        </fieldset>
      ))}
      {error && (
        <p id={`${id}-error`} className="text-xs font-semibold text-destructive">
          {error}
        </p>
      )}
    </fieldset>
  )
}
