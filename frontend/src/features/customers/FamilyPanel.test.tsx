import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'

import { AppRoutes } from '@/AppRoutes'
import ar from '@/i18n/ar.json'
import { counterMe, customerOf, customerRow, refuse, showCustomer } from '@/test/customers'
import { csrf, signedIn } from '@/test/me'
import { paged } from '@/test/paged'
import { pick } from '@/test/pick'
import { renderApp } from '@/test/render'
import { rowAction, rowMenu } from '@/test/rowMenu'
import { server, url } from '@/test/server'

import type { Customer } from './api'

const family: NonNullable<Customer['family']> = {
  id: 'f1',
  name: null,
  holder_id: 'c1',
  members: [
    {
      id: 'c1',
      code: 'C-2026-000001',
      name: 'أحمد محمود',
      relationship: 'holder',
      mobile: '+201012345678',
      mobile_verified: true,
      archived_at: null,
    },
    {
      id: 'c2',
      code: 'C-2026-000002',
      name: 'منى أحمد',
      relationship: 'spouse',
      mobile: '+201112345678',
      mobile_verified: true,
      archived_at: null,
    },
    {
      id: 'c3',
      code: 'C-2026-000003',
      name: 'يوسف أحمد',
      relationship: 'child',
      mobile: null,
      mobile_verified: false,
      archived_at: '2026-12-01T10:00:00+02:00',
    },
    {
      id: 'c4',
      code: 'C-2026-000004',
      name: 'سلمى أحمد',
      relationship: 'child',
      mobile: '+442079460958',
      mobile_verified: false,
      archived_at: null,
    },
    {
      id: 'c5',
      code: 'C-2026-000005',
      name: 'عمر أحمد',
      relationship: 'child',
      mobile: null,
      mobile_verified: false,
      archived_at: null,
    },
  ],
}
const holder = customerOf({ id: 'c1', name: 'أحمد محمود', relationship: 'holder', family })
const alone = customerOf({ id: 'c1', name: 'أحمد محمود' })

const open = () => renderApp(<AppRoutes />, { route: '/customers/c1?tab=family' })
const member = async (name: string) => (await screen.findByRole('link', { name })).closest('li')!

beforeEach(() => {
  server.use(csrf())
  signedIn(counterMe())
})

describe('the family', () => {
  it('lists the members with the holder marked and archived ones flagged', async () => {
    showCustomer(holder)
    open()

    const self = (await screen.findByText(ar.customers.members.you)).closest('li')!
    expect(within(self).getByText(ar.customers.page.holder)).toBeTruthy()
    expect(within(await member('منى أحمد')).getByText(ar.customers.relationships.spouse)).toBeTruthy()
    const archived = await member('يوسف أحمد')
    expect(within(archived).getByText(ar.customers.archived)).toBeTruthy()
    expect(archived.className).toContain('opacity-60')
  })

  it("flags a member's number that is not a checked mobile", async () => {
    showCustomer(holder)
    open()

    expect(within(await member('سلمى أحمد')).getByText(ar.customers.unverified)).toBeTruthy()
    expect(within(await member('منى أحمد')).queryByText(ar.customers.unverified)).toBeNull()
  })

  it('does not offer to make holder someone without a mobile', async () => {
    showCustomer(holder)
    const { user } = open()

    expect(await rowMenu(user, await member('عمر أحمد'))).toEqual([ar.customers.members.remove])
  })

  it('renames the family in the active branch', async () => {
    showCustomer(holder)
    let sent: { body: unknown; branch: string | null } | null = null
    server.use(
      http.patch(url('/api/families/f1'), async ({ request }) => {
        sent = { body: await request.json(), branch: request.headers.get('X-Branch-Id') }
        return HttpResponse.json({ data: { ...family, name: 'عائلة أحمد' } })
      }),
    )
    const { user } = open()

    await user.click(await screen.findByRole('button', { name: ar.customers.members.rename }))
    const dialog = await screen.findByRole('dialog', { name: ar.customers.members.renameTitle })
    const field = within(dialog).getByLabelText<HTMLInputElement>(ar.customers.members.familyName)
    expect(field.placeholder).not.toBe('')
    await user.type(field, '  عائلة أحمد ')
    await user.click(within(dialog).getByRole('button', { name: ar.common.save }))

    await waitFor(() => expect(sent).toEqual({ body: { name: 'عائلة أحمد' }, branch: 'b1' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('offers no changes without customers.manage', async () => {
    signedIn(counterMe(['customers.view']))
    showCustomer(holder)
    const { user } = open()

    expect(await rowMenu(user, await member('منى أحمد'))).toEqual([])
    expect(screen.queryByRole('button', { name: ar.customers.members.add })).toBeNull()
    expect(screen.queryByRole('button', { name: ar.customers.members.rename })).toBeNull()
  })

  it('makes another member holder in the active branch; an archived one is not offered', async () => {
    showCustomer(holder)
    let sent: { body: unknown; branch: string | null } | null = null
    server.use(
      http.patch(url('/api/families/f1'), async ({ request }) => {
        sent = { body: await request.json(), branch: request.headers.get('X-Branch-Id') }
        return HttpResponse.json({ data: family })
      }),
    )
    const { user } = open()

    expect(await rowMenu(user, await member('يوسف أحمد'))).toEqual([ar.customers.members.remove])
    await rowAction(user, await member('منى أحمد'), ar.customers.members.makeHolder)

    await waitFor(() => expect(sent).toEqual({ body: { holder_id: 'c2' }, branch: 'b1' }))
    expect(await screen.findByText(ar.customers.members.holderChanged)).toBeTruthy()
  })

  it('takes a member out after a confirmation that names them', async () => {
    showCustomer(holder)
    let removed = ''
    server.use(
      http.delete(url('/api/families/f1/members/:id'), ({ params }) => {
        removed = String(params.id)
        return HttpResponse.json({ data: family })
      }),
    )
    const { user } = open()

    const opener = await rowAction(user, await member('منى أحمد'), ar.customers.members.remove)
    const dialog = await screen.findByRole('dialog', { name: 'إخراج منى أحمد من العائلة؟' })
    await user.click(within(dialog).getByRole('button', { name: ar.customers.members.remove }))

    await waitFor(() => expect(removed).toBe('c2'))
    await waitFor(() => expect(document.activeElement).toBe(opener))
  })

  it('says why a member cannot be taken out', async () => {
    showCustomer(holder)
    server.use(http.delete(url('/api/families/f1/members/:id'), () => refuse('customer', 'holder_change_required')))
    const { user } = open()

    await rowAction(
      user,
      (await screen.findByText(ar.customers.members.you)).closest('li')!,
      ar.customers.members.remove,
    )
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: ar.customers.members.remove }),
    )

    expect(await screen.findByText(ar.errors.holder_change_required)).toBeTruthy()
  })
})

describe('adding a member', () => {
  it('adds a new customer with what they are to the holder', async () => {
    showCustomer(alone)
    let body: unknown
    server.use(
      http.post(url('/api/customers/c1/family-members'), async ({ request }) => {
        body = await request.json()
        return HttpResponse.json({ data: holder, meta: { member_id: 'c4' } }, { status: 201 })
      }),
    )
    const { user } = open()

    await user.click(await screen.findByRole('button', { name: ar.customers.members.add }))
    const dialog = await screen.findByRole('dialog', { name: ar.customers.members.addTitle })
    await user.type(within(dialog).getByLabelText(ar.customers.name), 'سلمى أحمد')
    await pick(user, ar.customers.relationship, ar.customers.relationships.child, dialog)
    await user.click(within(dialog).getByRole('button', { name: ar.customers.members.add }))

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(body).toEqual({
      name: 'سلمى أحمد',
      mobile: null,
      mobile_alt: null,
      gender: null,
      notes: null,
      whatsapp_opt_in: false,
      relationship: 'child',
    })
  })

  it('asks before moving someone out of another family, then sends the move', async () => {
    showCustomer(alone)
    server.use(
      http.get(url('/api/customers'), () =>
        paged([customerRow({ id: 'c9', name: 'سارة علي', code: 'C-2026-000009' })]),
      ),
    )
    const bodies: Record<string, unknown>[] = []
    server.use(
      http.post(url('/api/customers/c1/family-members'), async ({ request }) => {
        const body = (await request.json()) as Record<string, unknown>
        bodies.push(body)
        return body.move
          ? HttpResponse.json({ data: holder, meta: { member_id: 'c9' } }, { status: 201 })
          : HttpResponse.json(
              { message: 'no', errors: { customer_id: [{ code: 'already_in_family', params: { family_id: 'f9' } }] } },
              { status: 422 },
            )
      }),
    )
    const { user } = open()

    await user.click(await screen.findByRole('button', { name: ar.customers.members.add }))
    const dialog = await screen.findByRole('dialog', { name: ar.customers.members.addTitle })
    await user.click(within(dialog).getByRole('radio', { name: ar.customers.members.modeExisting }))
    await user.type(within(dialog).getByRole('combobox', { name: ar.customers.members.who }), 'سارة')
    await user.click(await screen.findByRole('option', { name: /سارة علي/ }))
    await pick(user, ar.customers.relationship, ar.customers.relationships.sibling, dialog)
    await user.click(within(dialog).getByRole('button', { name: ar.customers.members.add }))

    const alert = await within(dialog).findByRole('alert')
    expect(alert.textContent).toContain('سارة علي في عائلة أخرى')
    expect(bodies).toEqual([{ customer_id: 'c9', relationship: 'sibling' }])
    await user.click(within(alert).getByRole('button', { name: ar.customers.members.move }))

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(bodies[1]).toEqual({ customer_id: 'c9', relationship: 'sibling', move: true })
  })

  it('puts a refusal that is not the move in words', async () => {
    showCustomer(alone)
    server.use(http.post(url('/api/customers/c1/family-members'), () => refuse('customer', 'holder_needs_phone')))
    const { user } = open()

    await user.click(await screen.findByRole('button', { name: ar.customers.members.add }))
    const dialog = await screen.findByRole('dialog', { name: ar.customers.members.addTitle })
    await user.type(within(dialog).getByLabelText(ar.customers.name), 'سلمى أحمد')
    await pick(user, ar.customers.relationship, ar.customers.relationships.child, dialog)
    await user.click(within(dialog).getByRole('button', { name: ar.customers.members.add }))

    expect(await screen.findByText(ar.errors.holder_needs_phone)).toBeTruthy()
    expect(screen.getByRole('dialog')).toBeTruthy()
  })
})
