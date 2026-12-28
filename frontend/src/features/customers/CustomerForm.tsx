import { PhoneIcon } from 'lucide-react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'

import { applyServerErrors } from '@/api/errors'
import { FormSection, FormSheet, FormSheetCancel } from '@/components/FormSheet'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { useActiveBranch } from '@/lib/useActiveBranch'

import type { Customer, LookupMatch } from './api'
import { IdentityFields, MoreFields } from './CustomerFields'
import { DuplicateGuard, FamilyJoin } from './DuplicateGuard'
import { digitCount } from './format'
import { useAddNewFamilyMember, useCreateCustomer, useUpdateCustomer } from './hooks'
import { customerSchema, defaultsOf, relationshipOf, toInput, type CustomerOutput, type CustomerValues } from './schema'

/** The duplicate guard asks from this many digits. */
const LOOKUP_DIGITS = 6

type Props = {
  /** Absent: a new customer, opened on their page once saved. */
  customer?: Customer
  /** What was typed in the list search. */
  initial?: { name?: string; mobile?: string }
  onClose: () => void
  returnFocus: HTMLElement | null
}

const askable = (phone: string) => (digitCount(phone) >= LOOKUP_DIGITS ? phone.trim() : '')

/** The add and edit sheet. Mounted only while open. */
export function CustomerForm({ customer, initial, onClose, returnFocus }: Props) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  // Read once: the write goes to the branch the form was opened in.
  const branchId = useActiveBranch()
  const [joining, setJoining] = useState<LookupMatch | null>(null)
  const [phone, setPhone] = useState(() => askable(initial?.mobile ?? ''))
  const form = useForm<CustomerValues, unknown, CustomerOutput>({
    resolver: zodResolver(customerSchema(t, joining !== null)),
    defaultValues: defaultsOf(customer, initial),
  })
  const onError = (error: Error) => {
    const rest = applyServerErrors(form, error)
    if (rest) toast.error(rest)
  }
  const create = useCreateCustomer(onError)
  const update = useUpdateCustomer(customer?.id ?? '', onError)
  const join = useAddNewFamilyMember(onError)
  const pending = create.isPending || update.isPending || join.isPending
  const busy = pending && !(create.isPaused || update.isPaused || join.isPaused)
  const { errors, dirtyFields } = form.formState

  const opened = ({ data }: { data: Customer }) => void navigate(`/customers/${data.id}`)

  const submit = form.handleSubmit((values) => {
    if (pending || branchId === null) return
    if (customer) {
      const birth = Boolean(dirtyFields.age || dirtyFields.birth_date || dirtyFields.birth_mode)
      update.mutate({ input: toInput(values, birth), branchId }, { onSuccess: onClose })
    } else if (joining) {
      const input = { ...toInput(values), relationship: relationshipOf(values) }
      // The answer is the holder's; the page to open is the new member's.
      join.mutate(
        { holderId: joining.id, input, branchId },
        { onSuccess: ({ meta }) => void navigate(`/customers/${meta.member_id}`) },
      )
    } else {
      create.mutate({ input: toInput(values), branchId }, { onSuccess: opened })
    }
  })

  const leaveFamily = () => {
    setJoining(null)
    form.clearErrors('relationship')
  }
  const mobile = form.register('mobile', {
    // Another number may belong to someone else: the family chosen for the old one no longer holds.
    onChange: () => joining && leaveFamily(),
    onBlur: (event) => setPhone(askable(event.target.value)),
  })

  return (
    <FormSheet
      title={t(customer ? 'customers.edit' : 'customers.add')}
      description={customer ? customer.name : t('customers.addHint')}
      busy={busy}
      dirty={form.formState.isDirty && !busy}
      returnFocus={returnFocus}
      onClose={onClose}
      onSubmit={submit}
      footer={
        <>
          <FormSheetCancel>{t('common.cancel')}</FormSheetCancel>
          <Button type="submit" aria-disabled={pending || undefined}>
            {t('common.save')}
          </Button>
        </>
      }
    >
      <IdentityFields form={form} />
      <FormSection title={t('customers.contact')}>
        <Field label={t('customers.mobile')} error={errors.mobile?.message}>
          {(control) => (
            <Input
              {...control}
              {...mobile}
              icon={PhoneIcon}
              type="tel"
              dir="ltr"
              placeholder={t('placeholders.customerPhone')}
            />
          )}
        </Field>
        {joining ? (
          <FamilyJoin holder={joining} control={form.control} onCancel={leaveFamily} />
        ) : (
          // Joining a family makes a new customer: offered only while adding one.
          <DuplicateGuard phone={phone} exclude={customer?.id} onJoin={customer ? undefined : setJoining} />
        )}
        <Field label={t('customers.mobileAlt')} error={errors.mobile_alt?.message}>
          {(control) => (
            <Input
              {...control}
              {...form.register('mobile_alt')}
              icon={PhoneIcon}
              type="tel"
              dir="ltr"
              placeholder={t('placeholders.customerAltPhone')}
            />
          )}
        </Field>
      </FormSection>
      <MoreFields form={form} />
    </FormSheet>
  )
}
