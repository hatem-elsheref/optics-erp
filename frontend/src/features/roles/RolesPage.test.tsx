import { screen, waitFor, within } from '@testing-library/react'
import { delay, http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'

import { queryKeys } from '@/api/queryKeys'
import { AppRoutes } from '@/AppRoutes'
import i18n from '@/i18n'
import ar from '@/i18n/ar.json'
import en from '@/i18n/en.json'
import { csrf, makeMe, signedIn } from '@/test/me'
import { renderApp } from '@/test/render'
import { rowAction, rowMenu } from '@/test/rowMenu'
import { listQuery, paged } from '@/test/paged'
import { server, url } from '@/test/server'

import type { Role } from './api'

/** Backend `Permissions::GROUPS`. */
const catalogue = {
  branches: ['branches.manage', 'branches.all'],
  staff: ['users.manage', 'roles.manage'],
  settings: ['settings.manage'],
  audit: ['audit.view'],
  reports: ['reports.all_branches'],
  customers: ['customers.view', 'customers.manage', 'prescriptions.create', 'prescriptions.examine'],
  inventory: ['products.view', 'products.manage', 'stock.adjust', 'costs.view', 'stock.transfer'],
  suppliers: ['suppliers.view', 'suppliers.manage', 'purchases.manage', 'supplier_payments.create'],
  sales: [
    'sales.create',
    'sales.discount',
    'sales.discount_unlimited',
    'sales.price_override',
    'sales.return',
    'sales.defer_balance',
  ],
  cash: ['cash.operate', 'cash.view_all'],
}
const everything = Object.values(catalogue).flat()

const owner: Role = { id: 'r1', slug: 'owner', name: 'المدير', permissions: ['*'], is_system: true, users_count: 1 }
const cashier: Role = {
  id: 'r2',
  slug: 'cashier',
  name: 'كاشير',
  permissions: ['audit.view'],
  is_system: false,
  users_count: 2,
}
const keeper: Role = { ...cashier, id: 'r3', name: 'أمين مخزن', permissions: ['settings.manage'], users_count: 0 }

const page = (data: Role[], options?: Parameters<typeof paged>[1]) => paged(data, options)
const list = (...roles: Role[]) => server.use(http.get(url('/api/roles'), () => page(roles)))
const refuse = (field: string, code: string, params: Record<string, unknown> = {}) =>
  HttpResponse.json({ message: 'no', errors: { [field]: [{ code, params }] } }, { status: 422 })

const open = () => renderApp(<AppRoutes />, { route: '/roles' })

const row = async (name: string) => (await screen.findByRole('cell', { name: new RegExp(name) })).closest('tr')!
const button = (name: string, scope: HTMLElement = document.body) => within(scope).queryByRole('button', { name })
const dialog = () => screen.findByRole('dialog')
const box = (scope: HTMLElement, name: string) => within(scope).getByRole<HTMLButtonElement>('checkbox', { name })
const nameField = () => screen.getByLabelText<HTMLInputElement>(ar.roles.name)

beforeEach(() => {
  server.use(
    csrf(),
    http.get(url('/api/permissions'), () => HttpResponse.json({ data: catalogue })),
  )
})

/** Opens a role's dialog from its row, once the checklist is there. */
async function openRole(role: Role, label: string) {
  const view = open()
  await rowAction(view.user, await row(role.name), label)
  const box = await dialog()
  await within(box).findByRole('checkbox', { name: ar.permissions.audit.view })
  return { ...view, dialog: box }
}

describe('roles list', () => {
  it('lists the roles with how many have each, a page at a time', async () => {
    signedIn()
    server.use(
      http.get(url('/api/roles'), ({ request }) => {
        expect(request.headers.get('X-Branch-Id')).toBeNull()
        return new URL(request.url).searchParams.get('page') === '2'
          ? page([keeper], { total: 16, page: 2 })
          : page([cashier], { total: 16 })
      }),
    )
    const { user } = open()

    expect(within(await row(cashier.name)).getByRole('cell', { name: '2' })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: ar.list.page.replace('{{page}}', '2') }))

    expect(await row(keeper.name)).toBeTruthy()
    expect(screen.queryByRole('cell', { name: cashier.name })).toBeNull()
  })

  it('has a label for every permission and group, in both languages', () => {
    for (const lang of ['ar', 'en']) {
      const t = i18n.getFixedT(lang)
      for (const key of everything) expect(t(`permissions.${key}` as never)).not.toBe(`permissions.${key}`)
      for (const key of Object.keys(catalogue)) {
        expect(t(`permissionGroups.${key}` as never)).not.toBe(`permissionGroups.${key}`)
      }
    }
    expect(Object.keys(en.permissions)).toEqual(Object.keys(ar.permissions))
  })

  it('groups the checklist as the catalogue does', async () => {
    signedIn()
    list(cashier)
    const { dialog } = await openRole(cashier, ar.common.edit)

    const staff = within(dialog).getByRole('group', { name: ar.permissionGroups.staff })
    expect(box(staff, ar.permissions.users.manage)).toBeTruthy()
    expect(box(staff, ar.permissions.roles.manage)).toBeTruthy()
    expect(within(staff).getAllByRole('checkbox')).toHaveLength(2)
  })
})

describe('read only', () => {
  it.each([
    ['without branches.all', ['roles.manage']],
    ['without roles.manage', ['users.manage', 'branches.all']],
  ])('%s', async (_name, permissions) => {
    signedIn(makeMe({ permissions }))
    list(cashier)
    const { dialog } = await openRole(cashier, ar.roles.view)

    expect(button(ar.roles.add)).toBeNull()
    // The modal hides the table from role queries.
    expect(within(document.querySelector('tbody')!).queryByText(ar.roles.delete)).toBeNull()
    for (const checkbox of within(dialog).getAllByRole<HTMLButtonElement>('checkbox')) {
      expect(checkbox.disabled).toBe(true)
    }
    expect(box(dialog, ar.permissions.audit.view).getAttribute('aria-checked')).toBe('true')
    expect(nameField().readOnly).toBe(true)
    expect(button(ar.common.save, dialog)).toBeNull()
    expect(within(dialog).queryByText(ar.roles.notYours)).toBeNull()
  })

  it('locks the owner role and says why', async () => {
    signedIn(makeMe({ permissions: everything }))
    list(owner, cashier)
    const { dialog, user } = await openRole(owner, ar.roles.view)

    expect(within(dialog).getByText(ar.roles.systemNote)).toBeTruthy()
    for (const checkbox of within(dialog).getAllByRole<HTMLButtonElement>('checkbox')) {
      expect(checkbox.disabled).toBe(true)
      expect(checkbox.getAttribute('aria-checked')).toBe('true')
    }
    expect(button(ar.common.save, dialog)).toBeNull()
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(await rowMenu(user, await row(owner.name))).toEqual([ar.roles.view])
  })

  it('locks a role that holds more than the person does', async () => {
    signedIn()
    list(keeper)
    const { dialog } = await openRole(keeper, ar.roles.view)

    expect(within(dialog).getByText(ar.roles.beyondNote)).toBeTruthy()
    expect(box(dialog, ar.permissions.audit.view).disabled).toBe(true)
    expect(button(ar.common.save, dialog)).toBeNull()
  })
})

describe('adding and editing', () => {
  beforeEach(() => void signedIn())

  it('disables what the person does not hold, and says why', async () => {
    list(cashier)
    const { dialog } = await openRole(cashier, ar.common.edit)

    const lacked = box(dialog, ar.permissions.settings.manage)
    expect(lacked.disabled).toBe(true)
    const hint = document.getElementById(lacked.getAttribute('aria-describedby')!)
    expect(hint?.textContent).toBe(ar.roles.notYours)
    expect(box(dialog, ar.permissions.users.manage).disabled).toBe(false)
  })

  it('creates a role and reads the list again', async () => {
    let roles = [cashier]
    let body: unknown
    server.use(
      http.get(url('/api/roles'), () => page(roles)),
      http.post(url('/api/roles'), async ({ request }) => {
        body = await request.json()
        roles = [cashier, keeper]
        return HttpResponse.json({ data: keeper }, { status: 201 })
      }),
    )
    const { user } = open()
    await user.click(await screen.findByRole('button', { name: ar.roles.add }))
    const form = await dialog()

    await user.type(nameField(), keeper.name)
    await user.click(await within(form).findByRole('checkbox', { name: ar.permissions.audit.view }))
    await user.click(within(form).getByRole('button', { name: ar.common.save }))

    expect(await row(keeper.name)).toBeTruthy()
    expect(body).toEqual({ name: keeper.name, permissions: ['audit.view'] })
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('sends what it keeps and leaves out what was unticked', async () => {
    const role: Role = { ...cashier, permissions: ['branches.manage', 'audit.view'] }
    list(role)
    let body: unknown
    server.use(
      http.put(url('/api/roles/r2'), async ({ request }) => {
        body = await request.json()
        return HttpResponse.json({ data: role })
      }),
    )
    const { user, client, dialog } = await openRole(role, ar.common.edit)
    client.setQueryData(queryKeys.users.all(), [])

    await user.click(box(dialog, ar.permissions.branches.manage))
    await user.click(within(dialog).getByRole('button', { name: ar.common.save }))

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(body).toEqual({ name: role.name, permissions: ['audit.view'] })
    // The staff list shows role names.
    expect(client.getQueryState(queryKeys.users.all())?.isInvalidated).toBe(true)
  })

  it('opens a starter role under its name in the UI language, and saving it untouched keeps the stored name', async () => {
    await i18n.changeLanguage('en')
    list(cashier)
    const bodies: { name: string }[] = []
    server.use(
      http.put(url('/api/roles/r2'), async ({ request }) => {
        bodies.push((await request.json()) as { name: string })
        return HttpResponse.json({ data: cashier })
      }),
    )
    const view = open()
    const enRow = await row(en.roles.defaults.cashier)
    await view.user.click(within(enRow).getByRole('button', { name: new RegExp(en.list.rowActions.split('{{')[0]!) }))
    await view.user.click(await screen.findByRole('menuitem', { name: en.common.edit }))
    const sheet = await dialog()
    await within(sheet).findByRole('checkbox', { name: en.permissions.audit.view })
    const field = screen.getByLabelText<HTMLInputElement>(en.roles.name)
    expect(field.value).toBe(en.roles.defaults.cashier)

    await view.user.click(box(sheet, en.permissions.users.manage))
    await view.user.click(within(sheet).getByRole('button', { name: en.common.save }))
    await waitFor(() => expect(bodies).toHaveLength(1))
    expect(bodies[0]!.name).toBe(cashier.name)
  })

  it('sends a real rename of a starter role as typed', async () => {
    await i18n.changeLanguage('en')
    list(cashier)
    const bodies: { name: string }[] = []
    server.use(
      http.put(url('/api/roles/r2'), async ({ request }) => {
        bodies.push((await request.json()) as { name: string })
        return HttpResponse.json({ data: cashier })
      }),
    )
    const view = open()
    const enRow = await row(en.roles.defaults.cashier)
    await view.user.click(within(enRow).getByRole('button', { name: new RegExp(en.list.rowActions.split('{{')[0]!) }))
    await view.user.click(await screen.findByRole('menuitem', { name: en.common.edit }))
    const sheet = await dialog()
    await within(sheet).findByRole('checkbox', { name: en.permissions.audit.view })
    const field = screen.getByLabelText<HTMLInputElement>(en.roles.name)
    await view.user.clear(field)
    await view.user.type(field, 'Front desk')
    await view.user.click(within(sheet).getByRole('button', { name: en.common.save }))
    await waitFor(() => expect(bodies).toHaveLength(1))
    expect(bodies[0]!.name).toBe('Front desk')
  })

  it.each([
    ['loading', () => delay('infinite')],
    ['refused', () => new HttpResponse(null, { status: 403 })],
  ])('cannot save while the permissions are %s', async (_name, answer) => {
    list(cashier)
    let sent = 0
    server.use(
      http.get(url('/api/permissions'), async () => (await answer()) ?? new HttpResponse(null)),
      http.put(url('/api/roles/r2'), () => {
        sent += 1
        return HttpResponse.json({ data: cashier })
      }),
    )
    const view = open()
    await rowAction(view.user, await row(cashier.name), ar.common.edit)
    const form = await dialog()
    const save = within(form).getByRole('button', { name: ar.common.save })

    await view.user.click(save)

    expect(save.getAttribute('aria-disabled')).toBe('true')
    expect(sent).toBe(0)
  })

  it('shows the saved row at once, before the list is read again', async () => {
    let saved = false
    server.use(
      http.get(url('/api/roles'), async () => {
        if (saved) await delay('infinite')
        return page([cashier])
      }),
      http.put(url('/api/roles/r2'), () => {
        saved = true
        return HttpResponse.json({ data: { ...cashier, name: 'بائع' } })
      }),
    )
    const { user, client, dialog } = await openRole(cashier, ar.common.edit)

    await user.clear(nameField())
    await user.type(nameField(), 'بائع')
    await user.click(within(dialog).getByRole('button', { name: ar.common.save }))

    expect(await row('بائع')).toBeTruthy()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(client.getQueryState(queryKeys.auth.me())?.isInvalidated).toBe(false)
  })

  it('reads the person again after their own role is saved', async () => {
    const mine: Role = { ...cashier, id: 'r1' }
    let reads = 0
    server.use(
      http.get(url('/api/auth/me'), () => {
        reads += 1
        return HttpResponse.json({ data: makeMe() })
      }),
      http.put(url('/api/roles/r1'), () => HttpResponse.json({ data: mine })),
    )
    list(mine)
    const { user, dialog } = await openRole(mine, ar.common.edit)

    await user.click(within(dialog).getByRole('button', { name: ar.common.save }))

    await waitFor(() => expect(reads).toBe(2))
  })

  it.each([
    ['name', 'unique', ar.errors.unique],
    ['permissions', 'beyond_own', ar.errors.beyond_own],
  ])('shows a refused %s in the form', async (field, code, message) => {
    list(cashier)
    server.use(http.put(url('/api/roles/r2'), () => refuse(field, code, { permissions: ['settings.manage'] })))
    const { user, dialog } = await openRole(cashier, ar.common.edit)

    await user.click(within(dialog).getByRole('button', { name: ar.common.save }))

    expect(await within(dialog).findByText(message)).toBeTruthy()
  })

  it('says how many would be left without a branch', async () => {
    list(cashier)
    server.use(http.put(url('/api/roles/r2'), () => refuse('permissions', 'branches_required', { users: 3 })))
    const { user, dialog } = await openRole(cashier, ar.common.edit)

    await user.click(within(dialog).getByRole('button', { name: ar.common.save }))

    expect(await within(dialog).findByText(ar.roles.needBranches.replace('{{users}}', '3'))).toBeTruthy()
    expect(within(dialog).queryByText(ar.errors.branches_required)).toBeNull()
  })

  it('asks for a name before sending', async () => {
    list()
    const { user } = open()
    await user.click(await screen.findByRole('button', { name: ar.roles.add }))

    await user.click(within(await dialog()).getByRole('button', { name: ar.common.save }))

    expect(await screen.findByText(ar.errors.required)).toBeTruthy()
  })
})

describe('deleting', () => {
  // Deleting takes holding all the role holds.
  beforeEach(() => void signedIn(makeMe({ permissions: everything })))

  const title = (role: Role) => ar.roles.deleteTitle.replace('{{name}}', role.name)

  async function ask(role: Role) {
    const view = open()
    const opener = await rowAction(view.user, await row(role.name), ar.roles.delete)
    const box = await screen.findByRole('dialog', { name: title(role) })
    return { ...view, opener, dialog: box, confirm: () => within(box).getByRole('button', { name: ar.roles.delete }) }
  }

  it('asks first, and cancel sends nothing', async () => {
    list(keeper)
    const { user, opener, dialog } = await ask(keeper)

    await user.click(within(dialog).getByRole('button', { name: ar.common.cancel }))

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(opener))
  })

  it('removes the row once deleted and keeps the focus on the page', async () => {
    let deleted = false
    server.use(
      http.get(url('/api/roles'), async () => {
        if (deleted) await delay('infinite')
        return page([cashier, keeper])
      }),
      http.delete(url('/api/roles/r3'), () => {
        deleted = true
        return new HttpResponse(null, { status: 204 })
      }),
    )
    const { user, confirm } = await ask(keeper)

    await user.click(confirm())

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(screen.queryByRole('cell', { name: keeper.name })).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('heading', { name: ar.nav.roles })))
    expect(await screen.findByText(ar.common.deleted)).toBeTruthy()
  })

  it('is not offered for a role that holds more than the person does', async () => {
    signedIn()
    list(keeper, cashier)
    const { user } = open()

    expect(await rowMenu(user, await row(keeper.name))).toEqual([ar.roles.view])
    expect(await rowMenu(user, await row(cashier.name))).toEqual([ar.common.edit, ar.roles.delete])
  })

  it('says in the dialog how many still have the role', async () => {
    list(cashier)
    server.use(http.delete(url('/api/roles/r2'), () => refuse('role', 'role_in_use', { users: 2 })))
    const { user, dialog, confirm } = await ask(cashier)

    await user.click(confirm())

    const message = await within(dialog).findByRole('alert')
    expect(message.textContent).toBe(ar.errors.role_in_use.replace('{{users}}', '2'))
    expect(screen.getByRole('dialog')).toBeTruthy()
  })

  it('sends once while busy', async () => {
    list(keeper)
    let sent = 0
    server.use(
      http.delete(url('/api/roles/r3'), async () => {
        sent += 1
        await delay('infinite')
      }),
    )
    const { user, confirm } = await ask(keeper)

    await user.click(confirm())
    await waitFor(() => expect(confirm().getAttribute('aria-disabled')).toBe('true'))
    await user.click(confirm())
    await user.keyboard('{Escape}')

    expect(screen.getByRole('dialog')).toBeTruthy()
    expect(sent).toBe(1)
  })
})

describe('who may open the screen', () => {
  it('lets a staff manager read it, and links to it', async () => {
    signedIn(makeMe({ permissions: ['users.manage'] }))
    list(cashier)
    open()

    expect(await row(cashier.name)).toBeTruthy()
    expect(screen.getByRole('link', { name: ar.nav.roles })).toBeTruthy()
  })

  it('refuses someone with neither permission', async () => {
    signedIn(makeMe({ permissions: ['audit.view'] }))
    open()

    expect(await screen.findByText(ar.errorPages.forbidden.title)).toBeTruthy()
    expect(screen.queryByRole('link', { name: ar.nav.roles })).toBeNull()
  })
})

describe('search', () => {
  beforeEach(() => void signedIn())

  it('asks with the search once typing pauses, and says when nothing matches', async () => {
    const seen: Record<string, string>[] = []
    server.use(
      http.get(url('/api/roles'), ({ request }) => {
        const query = listQuery(request)
        seen.push(query)
        return page(query.q ? [] : [cashier])
      }),
    )
    const { user } = open()
    await row(cashier.name)

    await user.type(screen.getByRole('searchbox', { name: ar.roles.search }), 'xyz')

    expect(await screen.findByText(ar.list.noResults)).toBeTruthy()
    expect(seen.at(-1)).toEqual({ q: 'xyz' })
    expect(screen.queryByText(ar.roles.empty)).toBeNull()

    await user.click(screen.getAllByRole('button', { name: ar.list.clearFilters })[0]!)

    expect(await row(cashier.name)).toBeTruthy()
    expect(screen.getByRole<HTMLInputElement>('searchbox', { name: ar.roles.search }).value).toBe('')
  })

  it('says there are none yet, and offers to add one', async () => {
    list()
    open()

    expect(await screen.findByText(ar.roles.empty)).toBeTruthy()
    expect(screen.getAllByRole('button', { name: ar.roles.add })).toHaveLength(2)
  })
})
