import { PhoneIcon, TriangleAlertIcon, UserRoundIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Controller } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Combobox } from '@/components/ui/combobox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Segmented } from '@/components/ui/segmented'
import { Select } from '@/components/ui/select'
import type { SelectOption } from '@/components/ui/select'
import { CUSTOMER_SEARCH_MIN, useCustomerSearch } from '@/lib/customers'

import { RELATIONSHIPS, type Customer } from './api'
import { useAddMember, type MemberMode } from './useAddMember'

/** How long typing pauses before the server is asked (as in the list's search). */
const DELAY = 300

type Props = { customer: Customer; onClose: () => void; returnFocus: HTMLElement | null }

/** Picks an existing customer by the server's search; members of this family are left out. */
function useMemberOptions(customer: Customer, typed: string) {
  const [asked, setAsked] = useState('')
  useEffect(() => {
    const timer = setTimeout(() => setAsked(typed.trim()), DELAY)
    return () => clearTimeout(timer)
  }, [typed])
  const search = useCustomerSearch(asked)
  const inFamily = new Set([customer.id, ...(customer.family?.members.map((member) => member.id) ?? [])])
  const options: SelectOption[] = (asked.length >= CUSTOMER_SEARCH_MIN ? (search.data?.data ?? []) : [])
    .filter((row) => !inFamily.has(row.id) && row.archived_at === null)
    .map((row) => ({ value: row.id, label: row.name, hint: row.code }))
  return { options, loading: search.isFetching }
}

/** Adds someone to this customer's family. Mounted only while open; stays open while saving. */
export function AddMemberDialog({ customer, onClose, returnFocus }: Props) {
  const { t } = useTranslation()
  const { form, mode, switchMode, moving, setMoving, pending, busy, submit, move } = useAddMember(customer.id, onClose)
  const [typed, setTyped] = useState('')
  const [chosen, setChosen] = useState<SelectOption | undefined>()
  const { options, loading } = useMemberOptions(customer, typed)
  const { errors } = form.formState

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent
        onCloseAutoFocus={(event) => {
          if (!returnFocus?.isConnected) return
          event.preventDefault()
          returnFocus.focus()
        }}
      >
        <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-4" noValidate>
          <DialogHeader>
            <DialogTitle>{t('customers.members.addTitle')}</DialogTitle>
            <DialogDescription>{t('customers.members.addHint')}</DialogDescription>
          </DialogHeader>
          <Segmented<MemberMode>
            label={t('customers.members.mode')}
            value={mode}
            onChange={switchMode}
            options={[
              { value: 'new', label: t('customers.members.modeNew') },
              { value: 'existing', label: t('customers.members.modeExisting') },
            ]}
          />
          {mode === 'new' ? (
            <>
              <Field label={t('customers.name')} required error={errors.name?.message}>
                {(control) => (
                  <Input
                    {...control}
                    {...form.register('name')}
                    icon={UserRoundIcon}
                    placeholder={t('placeholders.customerName')}
                  />
                )}
              </Field>
              <Field
                label={t('customers.mobile')}
                hint={t('customers.members.mobileHint')}
                error={errors.mobile?.message}
              >
                {(control) => (
                  <Input
                    {...control}
                    {...form.register('mobile')}
                    icon={PhoneIcon}
                    type="tel"
                    dir="ltr"
                    placeholder={t('placeholders.customerPhone')}
                  />
                )}
              </Field>
            </>
          ) : (
            <Controller
              control={form.control}
              name="customer_id"
              render={({ field }) => (
                <Field
                  label={t('customers.members.who')}
                  required
                  hint={t('customers.members.searchHint')}
                  error={errors.customer_id?.message}
                >
                  {(control) => (
                    <Combobox
                      {...control}
                      ref={field.ref}
                      value={field.value}
                      onChange={(value) => {
                        setChosen(options.find((option) => option.value === value))
                        setMoving(false)
                        field.onChange(value)
                      }}
                      options={options}
                      selected={chosen}
                      onQueryChange={setTyped}
                      loading={loading}
                      emptyText={t('customers.members.noMatches')}
                      placeholder={t('placeholders.familySearch')}
                    />
                  )}
                </Field>
              )}
            />
          )}
          <Controller
            control={form.control}
            name="relationship"
            render={({ field }) => (
              <Field label={t('customers.relationship')} required error={errors.relationship?.message}>
                {(control) => (
                  <Select
                    {...control}
                    ref={field.ref}
                    value={field.value}
                    onChange={field.onChange}
                    placeholder={t('customers.chooseRelationship')}
                    options={RELATIONSHIPS.map((value) => ({ value, label: t(`customers.relationships.${value}`) }))}
                  />
                )}
              </Field>
            )}
          />
          {moving && (
            <div role="alert" className="flex flex-col gap-3 rounded-xl border border-warning/30 bg-warning/8 p-3">
              <p className="flex items-start gap-2 text-sm">
                <TriangleAlertIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />
                <span>
                  <b className="font-bold">{t('customers.members.moveTitle', { name: chosen?.label ?? '' })}</b>{' '}
                  {t('customers.members.moveBody')}
                </span>
              </p>
              <Button
                type="button"
                variant="outline"
                className="self-start"
                aria-disabled={pending || undefined}
                onClick={(event) => void move(event)}
              >
                {t('customers.members.move')}
              </Button>
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => !busy && onClose()}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" aria-disabled={pending || undefined} loading={busy}>
              {t('customers.members.add')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
