import { AtSignIcon, LockIcon, PhoneIcon, UserIcon } from 'lucide-react'
import type { UseFormReturn } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { PasswordInput } from '@/components/ui/password-input'

import type { UserValues } from './schema'

type Props = { form: UseFormReturn<UserValues>; creating: boolean }

/** Who they are and how they sign in. A password is set here only for someone new. */
export function UserIdentityFields({ form, creating }: Props) {
  const { t } = useTranslation()
  const { errors } = form.formState

  return (
    <>
      <Field label={t('users.name')} error={errors.name?.message}>
        {(control) => (
          <Input
            {...control}
            {...form.register('name')}
            icon={UserIcon}
            placeholder={t('placeholders.personName')}
            autoComplete="off"
          />
        )}
      </Field>
      <Field label={t('users.phone')} hint={t('users.loginHint')} error={errors.phone?.message}>
        {(control) => (
          <Input
            {...control}
            {...form.register('phone')}
            icon={PhoneIcon}
            placeholder={t('placeholders.phone')}
            type="tel"
            dir="ltr"
            autoComplete="off"
          />
        )}
      </Field>
      <Field label={t('users.username')} error={errors.username?.message}>
        {(control) => (
          <Input
            {...control}
            {...form.register('username')}
            icon={AtSignIcon}
            placeholder={t('placeholders.username')}
            dir="ltr"
            autoComplete="off"
          />
        )}
      </Field>
      {creating && (
        <Field label={t('users.password')} error={errors.password?.message}>
          {(control) => (
            <PasswordInput
              {...control}
              {...form.register('password')}
              icon={LockIcon}
              placeholder={t('placeholders.newPassword')}
              autoComplete="new-password"
            />
          )}
        </Field>
      )}
    </>
  )
}
