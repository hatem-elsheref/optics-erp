import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { screen } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { describe, expect, it } from 'vitest'
import { z } from 'zod'

import { applyServerErrors } from '@/api/errors'
import { apiJson } from '@/api/http'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'

import { renderApp } from './render'
import { server, url } from './server'

/** The pattern every form of the app follows (see CLAUDE.md), kept working by this test. */
function SampleForm() {
  const { t } = useTranslation()
  const schema = z.object({ name: z.string().min(1, t('errors.required')) })
  const form = useForm({ resolver: zodResolver(schema), defaultValues: { name: '' } })
  const save = useMutation({
    mutationFn: (body: z.infer<typeof schema>) => apiJson('/api/branches', { body }),
    meta: { done: 'common.saved', handlesError: true },
    onError: (error) => {
      const rest = applyServerErrors(form, error)
      if (rest) toast.error(rest)
    },
  })

  return (
    <form noValidate onSubmit={form.handleSubmit((values) => save.mutate(values))}>
      <Field label="name" error={form.formState.errors.name?.message}>
        {(control) => <Input {...control} {...form.register('name')} />}
      </Field>
      <Button type="submit" disabled={save.isPending}>
        {t('common.save')}
      </Button>
    </form>
  )
}

function answer(status: number, body: Record<string, unknown>) {
  server.use(
    http.get(url('/sanctum/csrf-cookie'), () => new HttpResponse(null, { status: 204 })),
    http.post(url('/api/branches'), () => HttpResponse.json(body, { status })),
  )
}

async function submit() {
  const { user } = renderApp(<SampleForm />)
  await user.type(screen.getByLabelText('name'), 'Maadi')
  await user.click(screen.getByRole('button', { name: 'حفظ' }))
}

describe('form pattern', () => {
  it('shows a server error under its field and the rest in a toast', async () => {
    answer(422, {
      message: 'The given data was invalid.',
      errors: { name: [{ code: 'unique', params: {} }], branch: [{ code: 'limit_branches', params: { max: 3 } }] },
    })

    await submit()

    expect(await screen.findByText('هذه القيمة مستخدمة من قبل.')).toBeTruthy()
    expect(screen.getByLabelText('name').getAttribute('aria-invalid')).toBe('true')
    expect(await screen.findByText('وصلت إلى الحد الأقصى للفروع (3).')).toBeTruthy()
  })

  it('says it was saved', async () => {
    answer(201, { data: {} })

    await submit()

    expect(await screen.findByText('تم الحفظ.')).toBeTruthy()
  })
})
