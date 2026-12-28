import { screen, waitFor, within } from '@testing-library/react'
import { delay, http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'

import { AppRoutes } from '@/AppRoutes'
import ar from '@/i18n/ar.json'
import { branchStore } from '@/lib/branchStore'
import { counterMe, customerOf, customerRow, listCustomers, lookupAnswers, lookupMatch, refuse } from '@/test/customers'
import { csrf, signedIn } from '@/test/me'
import { Path } from '@/test/Path'
import { pick } from '@/test/pick'
import { renderApp } from '@/test/render'
import { server, url } from '@/test/server'

import { CustomerForm } from './CustomerForm'

const created = customerOf({ id: 'c7', name: 'كريم عادل' })

const field = (label: string) => screen.getByLabelText<HTMLInputElement>(label)

async function openForm(route = '/customers') {
  const view = renderApp(
    <>
      <AppRoutes />
      <Path />
    </>,
    { route },
  )
  await view.user.click(await screen.findByRole('button', { name: ar.customers.add }))
  return { ...view, sheet: within(await screen.findByRole('dialog', { name: ar.customers.add })) }
}

beforeEach(() => {
  server.use(csrf())
  signedIn(counterMe())
  listCustomers(customerRow())
  server.use(http.get(url('/api/customers/:id'), () => HttpResponse.json({ data: created })))
})

describe('new customer', () => {
  it('sends a tidy payload in the active branch, then opens the customer', async () => {
    let body: unknown
    let branch: string | null = null
    lookupAnswers()
    server.use(
      http.post(url('/api/customers'), async ({ request }) => {
        body = await request.json()
        branch = request.headers.get('X-Branch-Id')
        return HttpResponse.json({ data: created }, { status: 201 })
      }),
    )
    const { user, sheet } = await openForm()

    await user.type(field(ar.customers.name), '  كريم عادل ')
    await user.type(field(ar.customers.mobile), ' 0101 234 5678 ')
    await user.type(field(ar.customers.age), '35')
    await pick(user, ar.customers.gender, ar.customers.male)
    await user.click(sheet.getByRole('switch', { name: ar.customers.whatsapp }))
    await user.click(sheet.getByRole('button', { name: ar.common.save }))

    await waitFor(() => expect(screen.getByTestId('path').textContent).toBe('/customers/c7'))
    expect(branch).toBe('b1')
    expect(body).toEqual({
      name: 'كريم عادل',
      mobile: '0101 234 5678',
      mobile_alt: null,
      gender: 'male',
      age: 35,
      notes: null,
      whatsapp_opt_in: true,
    })
  })

  it('sends a birth date instead of an age when that is chosen', async () => {
    let body: Record<string, unknown> = {}
    server.use(
      http.post(url('/api/customers'), async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>
        return HttpResponse.json({ data: created }, { status: 201 })
      }),
    )
    const { user, sheet } = await openForm()

    await user.type(field(ar.customers.name), 'كريم')
    await user.click(sheet.getByRole('radio', { name: ar.customers.byDate }))
    expect(sheet.queryByLabelText(ar.customers.age)).toBeNull()
    await user.click(sheet.getByRole('button', { name: ar.common.save }))

    await waitFor(() => expect(body.name).toBe('كريم'))
    expect(body).toMatchObject({ birth_date: null })
    expect(body).not.toHaveProperty('age')
  })

  it('pre-fills the phone or the name typed in the list search', async () => {
    lookupAnswers()
    let view = await openForm('/customers?q=01012345678')
    expect(field(ar.customers.mobile).value).toBe('01012345678')
    expect(field(ar.customers.name).value).toBe('')
    view.unmount()

    view = await openForm('/customers?q=%D8%B3%D8%A7%D8%B1%D8%A9')
    expect(field(ar.customers.name).value).toBe('سارة')
    expect(field(ar.customers.mobile).value).toBe('')
  })

  it('puts the server refusals on their fields', async () => {
    lookupAnswers()
    let answer = refuse('mobile', 'phone_invalid')
    server.use(http.post(url('/api/customers'), () => answer))
    const { user, sheet } = await openForm()

    await user.type(field(ar.customers.name), 'كريم')
    await user.type(field(ar.customers.mobile), '12ab')
    await user.click(sheet.getByRole('button', { name: ar.common.save }))
    expect(await sheet.findByText(ar.errors.phone_invalid)).toBeTruthy()
    expect(field(ar.customers.mobile).getAttribute('aria-invalid')).toBe('true')

    answer = refuse('mobile', 'contact_required')
    await user.clear(field(ar.customers.mobile))
    await user.click(sheet.getByRole('button', { name: ar.common.save }))
    expect(await sheet.findByText(ar.errors.contact_required)).toBeTruthy()
    expect(screen.getByRole('dialog', { name: ar.customers.add })).toBeTruthy()
  })

  it('keeps the busy save button focusable, and sends once', async () => {
    let posts = 0
    server.use(
      http.post(url('/api/customers'), async () => {
        posts += 1
        await delay('infinite')
        return HttpResponse.json({ data: created }, { status: 201 })
      }),
    )
    const { user, sheet } = await openForm()
    await user.type(field(ar.customers.name), 'كريم')
    const save = sheet.getByRole('button', { name: ar.common.save })

    save.focus()
    await user.keyboard('{Enter}')
    await waitFor(() => expect(save.getAttribute('aria-disabled')).toBe('true'))
    expect(save).toHaveProperty('disabled', false)
    expect(document.activeElement).toBe(save)

    await user.click(save)
    expect(posts).toBe(1)
  })

  it('checks the name before sending', async () => {
    const { user, sheet } = await openForm()
    await user.click(sheet.getByRole('button', { name: ar.common.save }))
    expect(await sheet.findByText(ar.errors.required)).toBeTruthy()
  })
})

describe('duplicate guard', () => {
  it('lists who has the number on blur, without blocking the save', async () => {
    const asked: string[] = []
    server.use(
      http.get(url('/api/customers/lookup'), ({ request }) => {
        asked.push(new URL(request.url).searchParams.get('phone') ?? '')
        return HttpResponse.json({
          data: [lookupMatch(), lookupMatch({ id: 'c8', name: 'قديم', archived_at: '2026-01-01T00:00:00+02:00' })],
        })
      }),
      http.post(url('/api/customers'), () => HttpResponse.json({ data: created }, { status: 201 })),
    )
    const { user, sheet } = await openForm()

    await user.type(field(ar.customers.mobile), '01012')
    await user.tab()
    expect(asked).toEqual([])

    await user.type(field(ar.customers.mobile), '345678')
    await user.tab()

    const guard = within(await sheet.findByRole('region', { name: ar.customers.duplicate.title }))
    expect(guard.getByText('سارة علي')).toBeTruthy()
    expect(guard.getByText(ar.customers.archived)).toBeTruthy()
    expect(guard.getAllByRole('link', { name: ar.customers.duplicate.open })[0]!.getAttribute('href')).toBe(
      '/customers/c9',
    )
    // An archived customer's family takes no one.
    expect(guard.getAllByRole('button', { name: /عائلة/ })).toHaveLength(1)
    expect(asked).toEqual(['01012345678'])

    await user.type(field(ar.customers.name), 'كريم')
    await user.click(sheet.getByRole('button', { name: ar.common.save }))
    await waitFor(() => expect(screen.getByTestId('path').textContent).toBe('/customers/c7'))
  })

  it('forgets the chosen family when the number changes', async () => {
    lookupAnswers(lookupMatch())
    const { user, sheet } = await openForm()

    await user.type(field(ar.customers.mobile), '01012345678')
    await user.tab()
    await user.click(
      await sheet.findByRole('button', { name: ar.customers.duplicate.addToFamily.replace('{{name}}', 'سارة علي') }),
    )
    const joining = ar.customers.duplicate.joining.replace('{{name}}', 'سارة علي')
    expect(sheet.getByText(joining)).toBeTruthy()

    await user.type(field(ar.customers.mobile), '9')

    expect(sheet.queryByText(joining)).toBeNull()
    expect(sheet.queryByLabelText(ar.customers.relationship)).toBeNull()
  })

  it('adds the new customer to the matching family through the family endpoint', async () => {
    let body: Record<string, unknown> = {}
    let branch: string | null = null
    lookupAnswers(lookupMatch())
    server.use(
      http.post(url('/api/customers/c9/family-members'), async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>
        branch = request.headers.get('X-Branch-Id')
        // The holder's customer comes back; the new member's id is in meta.
        return HttpResponse.json(
          { data: customerOf({ id: 'c9', name: 'سارة علي' }), meta: { member_id: 'c10' } },
          { status: 201 },
        )
      }),
    )
    const { user, sheet } = await openForm()

    await user.type(field(ar.customers.name), 'ليلى')
    await user.type(field(ar.customers.mobile), '01012345678')
    await user.tab()
    await user.click(
      await sheet.findByRole('button', { name: ar.customers.duplicate.addToFamily.replace('{{name}}', 'سارة علي') }),
    )
    expect(sheet.getByText(ar.customers.duplicate.joining.replace('{{name}}', 'سارة علي'))).toBeTruthy()

    await user.click(sheet.getByRole('button', { name: ar.common.save }))
    expect(await sheet.findByText(ar.errors.required)).toBeTruthy()
    await pick(user, ar.customers.relationship, ar.customers.relationships.child)
    await user.click(sheet.getByRole('button', { name: ar.common.save }))

    await waitFor(() => expect(screen.getByTestId('path').textContent).toBe('/customers/c10'))
    expect(branch).toBe('b1')
    expect(body).toMatchObject({ name: 'ليلى', mobile: '01012345678', relationship: 'child' })
  })
})

describe('editing a customer', () => {
  it('patches in the active branch, leaving the estimated birth date alone when untouched', async () => {
    let body: Record<string, unknown> = {}
    let branch: string | null = null
    server.use(
      http.patch(url('/api/customers/c7'), async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>
        branch = request.headers.get('X-Branch-Id')
        return HttpResponse.json({ data: created })
      }),
    )
    branchStore.set('b2')
    let closed = false
    const customer = customerOf({
      id: 'c7',
      name: 'كريم',
      age: 40,
      birth_date: '1986-01-01',
      birth_date_estimated: true,
    })
    const { user } = renderApp(<CustomerForm customer={customer} returnFocus={null} onClose={() => (closed = true)} />)

    expect(field(ar.customers.age).value).toBe('40')
    await user.type(field(ar.customers.name), ' عادل')
    await user.click(screen.getByRole('button', { name: ar.common.save }))

    await waitFor(() => expect(closed).toBe(true))
    expect(branch).toBe('b2')
    expect(body).toEqual({
      name: 'كريم عادل',
      mobile: customer.mobile,
      mobile_alt: null,
      gender: null,
      notes: null,
      whatsapp_opt_in: false,
    })
    // Adding to someone's family makes a new customer: not offered while editing.
    expect(screen.queryByRole('button', { name: /عائلة/ })).toBeNull()
  })
})
