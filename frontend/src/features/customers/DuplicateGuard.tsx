import { ExternalLinkIcon, UsersRoundIcon } from 'lucide-react'
import { useId } from 'react'
import { useController, type Control } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Select } from '@/components/ui/select'

import { RELATIONSHIPS, type LookupMatch } from './api'
import { usePhoneLookup } from './hooks'
import type { CustomerValues } from './schema'

type Props = {
  /** The number as typed, once it is long enough to ask about; empty asks nothing. */
  phone: string
  /** The customer being edited, who is not their own duplicate. */
  exclude?: string
  /** Puts the new customer in the match's family; absent while editing. */
  onJoin?: (match: LookupMatch) => void
}

/**
 * Who already has this number: open their file, or put the new customer in their family. A warning, never a block:
 * saving as a separate customer stays possible.
 */
export function DuplicateGuard({ phone, exclude, onJoin }: Props) {
  const { t } = useTranslation()
  const titleId = useId()
  const matches = (usePhoneLookup(phone).data ?? []).filter((match) => match.id !== exclude)
  if (phone === '' || matches.length === 0) return null

  return (
    <section
      aria-labelledby={titleId}
      className="flex flex-col gap-2 rounded-xl border border-warning/30 bg-warning/8 p-3"
    >
      <div>
        <h3 id={titleId} className="text-sm font-bold text-warning">
          {t('customers.duplicate.title')}
        </h3>
        <p className="text-xs text-muted-foreground">{t('customers.duplicate.hint')}</p>
      </div>
      <ul className="flex flex-col gap-1.5">
        {matches.map((match) => (
          <li key={match.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-lg bg-card px-3 py-2">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <span className="truncate font-medium">{match.name}</span>
              <span dir="ltr" className="text-xs text-muted-foreground tabular-nums">
                {match.code}
              </span>
              {match.archived_at && <Badge tone="neutral">{t('customers.archived')}</Badge>}
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link to={`/customers/${match.id}`}>
                <ExternalLinkIcon aria-hidden className="rtl:-scale-x-100" />
                {t('customers.duplicate.open')}
              </Link>
            </Button>
            {/* An archived customer's family takes no one (`customer_archived`). */}
            {onJoin && !match.archived_at && (
              <Button type="button" variant="outline" size="sm" onClick={() => onJoin(match)}>
                <UsersRoundIcon aria-hidden />
                {t('customers.duplicate.addToFamily', { name: match.name })}
              </Button>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}

type JoinProps = { holder: LookupMatch; control: Control<CustomerValues>; onCancel: () => void }

/** Going into `holder`'s family: what the new customer is to them, or back to a separate customer. */
export function FamilyJoin({ holder, control, onCancel }: JoinProps) {
  const { t } = useTranslation()
  const { field, fieldState } = useController({ control, name: 'relationship' })

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-primary/30 bg-primary/6 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium">{t('customers.duplicate.joining', { name: holder.name })}</p>
        <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
          {t('customers.duplicate.separate')}
        </Button>
      </div>
      <Field label={t('customers.relationship')} required error={fieldState.error?.message}>
        {(props) => (
          <Select
            {...props}
            ref={field.ref}
            value={field.value}
            onChange={field.onChange}
            placeholder={t('customers.chooseRelationship')}
            options={RELATIONSHIPS.map((value) => ({ value, label: t(`customers.relationships.${value}`) }))}
          />
        )}
      </Field>
    </div>
  )
}
