import { useId, type Ref } from 'react'
import { useTranslation } from 'react-i18next'

import { errorMessage } from '@/api/errors'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'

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
      <legend className="mb-3 text-sm font-semibold">{t('roles.permissions')}</legend>
      {catalogue.isPending && <output>{t('common.loading')}</output>}
      {catalogue.isError && (
        <div className="flex flex-wrap items-center gap-3">
          <p role="alert">{errorMessage(catalogue.error)}</p>
          <Button variant="outline" onClick={() => void catalogue.refetch()}>
            {t('common.retry')}
          </Button>
        </div>
      )}
      {Object.entries(catalogue.data ?? {}).map(([group, permissions]) => (
        <fieldset key={group} className="flex flex-col gap-2">
          <legend className="mb-2 text-sm text-muted-foreground">
            {t(`permissionGroups.${group}` as never, { defaultValue: group })}
          </legend>
          {permissions.map((permission) => {
            const box = `${id}-${permission}`
            const hint = explain && !holds(permission) ? `${box}-hint` : undefined
            return (
              <div key={permission} className="flex flex-wrap items-center gap-2">
                <Checkbox
                  id={box}
                  aria-describedby={hint}
                  disabled={lock !== null || !holds(permission)}
                  checked={value.includes(permission) || value.includes('*')}
                  onCheckedChange={(checked) =>
                    onChange(checked === true ? [...value, permission] : value.filter((held) => held !== permission))
                  }
                />
                <Label htmlFor={box}>{t(`permissions.${permission}` as never, { defaultValue: permission })}</Label>
                {hint && (
                  <span id={hint} className="text-xs text-muted-foreground">
                    {t('roles.notYours')}
                  </span>
                )}
              </div>
            )
          })}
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
