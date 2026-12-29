import { screen, waitFor, within } from '@testing-library/react'
import { delay, http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'

import { queryKeys } from '@/api/queryKeys'
import { AppRoutes } from '@/AppRoutes'
import ar from '@/i18n/ar.json'
import type { Branch } from '@/lib/branches'
import type { Role } from '@/lib/roles'
import { csrf, maadi, makeMe, nasrCity, signedIn } from '@/test/me'
import { renderApp } from '@/test/render'
import { rowAction, rowMenu, rowMenuButton } from '@/test/rowMenu'
import { paged } from '@/test/paged'
import { pick, picker } from '@/test/pick'
import { server, url } from '@/test/server'

import type { User } from './api'

const role = (over: Partial<Role>): Role => ({
  id: 'r2',
  slug: 'cashier',
  name: 'كاشير',
  permissions: [],
  is_system: false,
  users_count: 0,
  ...over,
})
const owner = role({ id: 'r1', slug: 'owner', name: 'المالك', permissions: ['*'], is_system: true })
const cashier = role({})
const area = role({ id: 'r3', slug: 'area', name: 'مدير منطقة', permissions: ['branches.all'] })
const accountant = role({ id: 'r4', slug: 'acc', name: 'محاسب', permissions: ['settings.manage'] })

const user = (over: Partial<User>): User => ({
  id: 'u2',
  name: 'سارة',
  phone: '+201112345678',
  username: null,
  role: { id: cashier.id, slug: cashier.slug, name: cashier.name },
  branches: [maadi],
  permissions_grant: [],
  permissions_deny: [],
  is_active: true,
  last_login_at: null,
  ...over,
})
const sara = user({})
const me = user({ id: 'u1', name: 'منى', username: 'mona', role: { id: 'r5', slug: 'manager', name: 'مدير فرع' } })
const boss = user({ id: 'u3', name: 'حاتم', role: { id: owner.id, slug: owner.slug, name: owner.name } })

/** A manager of one branch. */
const manager = makeMe({
  role: me.role,
  permissions: ['users.manage', 'audit.view'],
  branches: [maadi],
})
const admin = makeMe()

const shopBranch = (branch: typeof maadi, over: Partial<Branch> = {}): Branch => ({
  ...branch,
  phone: null,
  address: null,
  is_active: true,
  ...over,
})

const page = <Row,>(data: Row[], options?: Parameters<typeof paged>[1]) => paged(data, options)
const list = (...users: User[]) => server.use(http.get(url('/api/users'), () => page(users)))
const refuse = (field: string, code: string, params: Record<string, unknown> = {}) =>
  HttpResponse.json({ message: 'no', errors: { [field]: [{ code, params }] } }, { status: 422 })

/** Collects the body of each write, and answers with `answer`. */
function writes(method: 'post' | 'put', path: string, answer: () => Response) {
  const bodies: unknown[] = []
  server.use(
    http[method](url(path), async ({ request }) => {
      expect(request.headers.get('X-Branch-Id')).toBeNull()
      bodies.push(await request.json().catch(() => null))
      return answer()
    }),
  )
  return bodies
}

const open = () => renderApp(<AppRoutes />, { route: '/users' })
const row = async (name: string) => (await screen.findByRole('cell', { name })).closest('tr')!
const dialog = () => screen.findByRole('dialog')
const field = (scope: HTMLElement, name: string) => within(scope).getByLabelText<HTMLInputElement>(name)
const group = (scope: HTMLElement, name: string) => within(scope).getByRole('group', { name })
/** The branches the form offers, as the open picker lists them (label, then the hint). */
async function offered(view: View & { dialog: HTMLElement }) {
  await view.user.click(picker(ar.users.branches, view.dialog))
  const names = (await screen.findAllByRole('option')).map((item) =>
    Array.from(item.querySelectorAll('span > span'))
      .map((part) => part.textContent)
      .join(' · '),
  )
  await view.user.keyboard('{Escape}')
  await waitFor(() => expect(screen.queryAllByRole('option')).toHaveLength(0))
  return names
}
const chips = (view: View & { dialog: HTMLElement }) =>
  Array.from(picker(ar.users.branches, view.dialog).parentElement!.querySelectorAll('[data-chip-label]')).map(
    (chip) => chip.textContent,
  )
const boxes = (scope: HTMLElement) =>
  within(scope)
    .getAllByRole('checkbox')
    .map((box) => (box as HTMLButtonElement).labels![0]!.textContent)

beforeEach(() => {
  server.use(
    csrf(),
    http.get(url('/api/roles'), () => page([owner, cashier, area, accountant])),
    http.get(url('/api/branches'), () =>
      page([
        shopBranch(maadi),
        shopBranch(nasrCity),
        shopBranch({ id: 'b3', code: 'OLD', name: 'القديم', kind: 'shop' }, { is_active: false }),
      ]),
    ),
  )
})

type View = ReturnType<typeof open>

async function ready(form: HTMLElement) {
  await waitFor(() => expect(within(form).queryByText(ar.common.loading)).toBeNull())
}

async function openAdd() {
  const view = open()
  await view.user.click(await screen.findByRole('button', { name: ar.users.add }))
  const form = await dialog()
  await ready(form)
  return { ...view, dialog: form }
}

async function openEdit(target: User) {
  const view = open()
  await rowAction(view.user, await row(target.name), ar.common.edit)
  const form = await dialog()
  await ready(form)
  return { ...view, dialog: form }
}

const pickRole = (view: View, form: HTMLElement, name: string) => pick(view.user, ar.users.role, name, form)

const save = (view: View, form: HTMLElement) =>
  view.user.click(within(form).getByRole('button', { name: ar.common.save }))

describe('staff list', () => {
  beforeEach(() => void signedIn(admin))

  it('shows role, branches and login, a page at a time', async () => {
    server.use(
      http.get(url('/api/users'), ({ request }) => {
        expect(request.headers.get('X-Branch-Id')).toBeNull()
        return new URL(request.url).searchParams.get('page') === '2'
          ? page([boss], { total: 16, page: 2 })
          : page([sara], { total: 16 })
      }),
    )
    const view = open()

    const first = await row(sara.name)
    for (const text of [sara.phone!, cashier.name, maadi.name, ar.users.active]) {
      expect(within(first).getByText(text)).toBeTruthy()
    }
    await view.user.click(screen.getByRole('button', { name: ar.list.page.replace('{{page}}', '2') }))

    expect(await row(boss.name)).toBeTruthy()
  })

  it('says "all branches" for someone who has them without any assigned', async () => {
    list(user({ branches: [], role: { id: area.id, slug: area.slug, name: area.name } }), boss)
    open()

    const found = await row(sara.name)
    expect(await within(found).findByText(ar.users.everyBranch)).toBeTruthy()
  })

  it('offers neither deactivate nor reset on your own row, and points to the profile', async () => {
    signedIn(makeMe({ ...admin, id: me.id }))
    list(me, sara)
    const view = open()

    const mine = await row(me.name)
    await waitFor(() => expect(rowMenuButton(mine)).toBeTruthy())
    expect(await rowMenu(view.user, mine)).toEqual([ar.common.edit, ar.users.profile])
    await view.user.click(rowMenuButton(mine)!)
    expect((await screen.findByRole('menuitem', { name: ar.users.profile })).getAttribute('href')).toBe('/profile')
    await view.user.keyboard('{Escape}')
    expect(await rowMenu(view.user, await row(sara.name))).toEqual([
      ar.common.edit,
      ar.users.resetPassword,
      ar.users.deactivate,
    ])
  })

  it.each([
    ['an owner', boss],
    ['someone whose role holds more', user({ role: { id: accountant.id, slug: 'acc', name: accountant.name } })],
    ['someone granted more', user({ permissions_grant: ['settings.manage'] })],
  ])('offers nothing on %s', async (_name, target) => {
    signedIn(manager)
    list(target)
    open()

    const found = await row(target.name)
    await waitFor(() => expect(within(found).getByText(ar.users.beyond)).toBeTruthy())
    expect(rowMenuButton(found)).toBeNull()
  })

  it('is closed without users.manage', async () => {
    signedIn(makeMe({ permissions: ['roles.manage', 'branches.all'] }))
    open()

    expect(await screen.findByText(ar.errorPages.forbidden.title)).toBeTruthy()
  })
})

describe('the form', () => {
  it('offers a branch manager only their own branches and what they can assign', async () => {
    signedIn(manager)
    server.use(http.get(url('/api/branches'), () => HttpResponse.error()))
    list(me)
    const view = await openAdd()

    expect(await offered(view)).toEqual([`${maadi.name} · ${maadi.code}`])
    for (const name of [ar.users.grant, ar.users.deny]) {
      expect(boxes(group(view.dialog, name))).toEqual([ar.permissions.users.manage, ar.permissions.audit.view])
    }
    await view.user.click(picker(ar.users.role, view.dialog))
    expect(screen.getAllByRole('option').map((item) => item.textContent)).toEqual([
      expect.stringContaining(cashier.name),
    ])
  })

  it('offers every branch with branches.all, marking closed ones', async () => {
    signedIn(admin)
    list()
    const view = await openAdd()

    expect(await offered(view)).toEqual([
      `${maadi.name} · ${maadi.code}`,
      `${nasrCity.name} · ${nasrCity.code}`,
      `القديم · OLD · ${ar.users.inactiveBranch}`,
    ])
  })

  it('keeps a closed branch the person has, which the manager list leaves out', async () => {
    signedIn(manager)
    const closed = { id: 'b3', code: 'OLD', name: 'القديم' }
    const target = user({ branches: [maadi, closed] })
    list(target)
    const bodies = writes('put', '/api/users/u2', () => HttpResponse.json({ data: target }))
    const view = await openEdit(target)

    expect(chips(view)).toEqual([maadi.name, closed.name])
    await save(view, view.dialog)

    await waitFor(() => expect(bodies).toHaveLength(1))
    expect(bodies[0]).toMatchObject({ branch_ids: [maadi.id, closed.id] })
  })

  it.each([
    ['neither phone nor username', {}, ar.errors.login_required],
    ['a bad phone', { phone: '0221234567' }, ar.errors.phone_invalid],
    ['a phone as username', { username: '01012345678' }, ar.errors.username_phone_like],
  ])('refuses %s before sending', async (_name, values: { phone?: string; username?: string }, message) => {
    signedIn(admin)
    list()
    const view = await openAdd()

    if (values.phone) await view.user.type(field(view.dialog, ar.users.phone), values.phone)
    if (values.username) await view.user.type(field(view.dialog, ar.users.username), values.username)
    await save(view, view.dialog)

    expect(await within(view.dialog).findByText(message)).toBeTruthy()
    // Everything else wrong is said at the same time.
    expect(within(view.dialog).getByText(ar.errors.min.replace('{{min}}', '8'))).toBeTruthy()
    expect(within(view.dialog).getAllByText(ar.errors.required)).toHaveLength(2)
  })

  it('asks for a branch unless the role or a grant gives them all', async () => {
    signedIn(admin)
    list()
    const view = await openAdd()
    await pickRole(view, view.dialog, cashier.name)
    await save(view, view.dialog)

    expect(await within(view.dialog).findByText(ar.errors.branches_required)).toBeTruthy()

    await view.user.click(
      within(group(view.dialog, ar.users.grant)).getByRole('checkbox', { name: ar.permissions.branches.all }),
    )
    await save(view, view.dialog)
    await waitFor(() => expect(within(view.dialog).queryByText(ar.errors.branches_required)).toBeNull())

    await view.user.click(
      within(group(view.dialog, ar.users.deny)).getByRole('checkbox', { name: ar.permissions.branches.all }),
    )
    await save(view, view.dialog)
    expect(await within(view.dialog).findByText(ar.errors.branches_required)).toBeTruthy()
  })

  it('creates a user and reads the list again', async () => {
    signedIn(admin)
    let users: User[] = []
    server.use(http.get(url('/api/users'), () => page(users)))
    const bodies = writes('post', '/api/users', () => {
      users = [sara]
      return HttpResponse.json({ data: sara }, { status: 201 })
    })
    const view = await openAdd()

    await view.user.type(field(view.dialog, ar.users.name), sara.name)
    await view.user.type(field(view.dialog, ar.users.phone), '011 1234-5678')
    await view.user.type(field(view.dialog, ar.users.password), 'secret-pass')
    await pickRole(view, view.dialog, cashier.name)
    await pick(view.user, ar.users.branches, maadi.name, view.dialog)
    await view.user.keyboard('{Escape}')
    await save(view, view.dialog)

    expect(await row(sara.name)).toBeTruthy()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(bodies).toEqual([
      {
        name: sara.name,
        phone: '011 1234-5678',
        username: null,
        password: 'secret-pass',
        role_id: cashier.id,
        branch_ids: [maadi.id],
        permissions_grant: [],
        permissions_deny: [],
      },
    ])
  })

  it('replaces everything but the password, keeping what it cannot offer', async () => {
    signedIn(manager)
    const target = user({ permissions_deny: ['settings.manage', 'audit.view'] })
    list(target)
    const bodies = writes('put', '/api/users/u2', () => HttpResponse.json({ data: target }))
    const view = await openEdit(target)

    expect(view.dialog.querySelector('input[type="password"]')).toBeNull()
    // What the actor cannot offer is listed, not ticked or unticked.
    const kept = ar.users.keptOverrides.replace('{{list}}', ar.permissions.settings.manage)
    expect(within(group(view.dialog, ar.users.deny)).getByText(kept)).toBeTruthy()
    expect(within(group(view.dialog, ar.users.grant)).queryByText(kept)).toBeNull()
    await view.user.click(
      within(group(view.dialog, ar.users.deny)).getByRole('checkbox', { name: ar.permissions.audit.view }),
    )
    await save(view, view.dialog)

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(bodies).toEqual([
      {
        name: target.name,
        phone: target.phone,
        username: null,
        role_id: cashier.id,
        branch_ids: [maadi.id],
        permissions_grant: [],
        permissions_deny: ['settings.manage'],
      },
    ])
    expect(view.client.getQueryState(queryKeys.auth.me())?.isInvalidated).toBe(false)
  })

  it('has no overrides for the owner role and sends none', async () => {
    signedIn(admin)
    const target = user({ permissions_grant: ['audit.view'] })
    list(target)
    const bodies = writes('put', '/api/users/u2', () => HttpResponse.json({ data: target }))
    const view = await openEdit(target)

    await pickRole(view, view.dialog, owner.name)
    expect(within(view.dialog).queryByRole('group', { name: ar.users.grant })).toBeNull()
    expect(within(view.dialog).queryByRole('group', { name: ar.users.deny })).toBeNull()
    await save(view, view.dialog)

    await waitFor(() => expect(bodies).toHaveLength(1))
    expect(bodies[0]).toMatchObject({ role_id: owner.id, permissions_grant: [], permissions_deny: [] })
  })

  it('reads the person again after saving themselves', async () => {
    signedIn(manager)
    list(user({ ...me, role: { id: cashier.id, slug: cashier.slug, name: cashier.name } }))
    let reads = 0
    server.use(
      http.get(url('/api/auth/me'), () => {
        reads += 1
        return HttpResponse.json({ data: manager })
      }),
    )
    writes('put', '/api/users/u1', () => HttpResponse.json({ data: me }))
    const view = await openEdit(me)

    await save(view, view.dialog)

    await waitFor(() => expect(reads).toBe(2))
  })

  it.each([
    ['phone', 'unique', ar.errors.unique],
    ['role_id', 'beyond_own', ar.errors.beyond_own],
    ['branch_ids', 'beyond_own', ar.errors.beyond_own],
    ['permissions_grant', 'beyond_own', ar.errors.beyond_own],
    ['username', 'unique', ar.errors.unique],
  ])('shows a refused %s in the form', async (name, code, message) => {
    signedIn(admin)
    list(sara)
    writes('put', '/api/users/u2', () => refuse(name, code))
    const view = await openEdit(sara)

    await save(view, view.dialog)

    expect(await within(view.dialog).findByText(message)).toBeTruthy()
  })

  it.each([
    ['limit_users', { max: 10 }, ar.errors.limit_users.replace('{{max}}', '10')],
    ['last_owner', {}, ar.errors.last_owner],
    ['beyond_own', {}, ar.errors.beyond_own],
  ])('says a refusal about the user as a whole (%s)', async (code, params, message) => {
    signedIn(admin)
    list(sara)
    writes('put', '/api/users/u2', () => refuse('user', code, params))
    const view = await openEdit(sara)

    await save(view, view.dialog)

    expect(await screen.findByText(message)).toBeTruthy()
    expect(screen.getByRole('dialog')).toBeTruthy()
  })
})

describe('switching off and on', () => {
  beforeEach(() => void signedIn(admin))

  async function ask() {
    const view = open()
    const opener = await rowAction(view.user, await row(sara.name), ar.users.deactivate)
    const name = ar.users.deactivateTitle.replace('{{name}}', sara.name)
    return { ...view, opener, dialog: await screen.findByRole('dialog', { name }) }
  }

  it('asks first, and cancel sends nothing', async () => {
    list(sara)
    const view = await ask()

    await view.user.click(within(view.dialog).getByRole('button', { name: ar.common.cancel }))

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(view.opener))
  })

  it('shows the user as inactive at once', async () => {
    let sent = false
    server.use(
      http.get(url('/api/users'), async () => {
        if (sent) await delay('infinite')
        return page([sara])
      }),
    )
    writes('post', '/api/users/u2/deactivate', () => {
      sent = true
      return HttpResponse.json({ data: { ...sara, is_active: false } })
    })
    const view = await ask()

    await view.user.click(within(view.dialog).getByRole('button', { name: ar.users.deactivate }))

    expect(await within(await row(sara.name)).findByText(ar.users.inactive)).toBeTruthy()
    expect(await rowMenu(view.user, await row(sara.name))).toContain(ar.users.activate)
  })

  it('says why the last owner stays', async () => {
    list(sara)
    writes('post', '/api/users/u2/deactivate', () => refuse('user', 'last_owner'))
    const view = await ask()

    await view.user.click(within(view.dialog).getByRole('button', { name: ar.users.deactivate }))

    expect(await screen.findByText(ar.errors.last_owner)).toBeTruthy()
  })

  it('activates in one click, and says when the shop is full', async () => {
    list(user({ is_active: false }))
    writes('post', '/api/users/u2/activate', () => refuse('user', 'limit_users', { max: 3 }))
    const view = open()

    await rowAction(view.user, await row(sara.name), ar.users.activate)

    expect(await screen.findByText(ar.errors.limit_users.replace('{{max}}', '3'))).toBeTruthy()
  })
})

describe('resetting a password', () => {
  beforeEach(() => {
    signedIn(admin)
    list(sara)
  })

  async function ask() {
    const view = open()
    const opener = await rowAction(view.user, await row(sara.name), ar.users.resetPassword)
    const name = ar.users.resetTitle.replace('{{name}}', sara.name)
    const form = await screen.findByRole('dialog', { name })
    const type = async (password: string, again: string) => {
      await view.user.type(field(form, ar.users.newPassword), password)
      await view.user.type(field(form, ar.users.confirmPassword), again)
      await view.user.click(within(form).getByRole('button', { name: ar.common.save }))
    }
    return { ...view, opener, dialog: form, type }
  }

  it('says the sessions end, and wants the password twice', async () => {
    const view = await ask()

    expect(within(view.dialog).getByText(ar.users.temporaryBody)).toBeTruthy()
    await view.type('secret-pass', 'secret-past')

    expect(await within(view.dialog).findByText(ar.errors.confirmed)).toBeTruthy()
  })

  it('sends it, confirms and closes', async () => {
    const bodies = writes('put', '/api/users/u2/password', () => new HttpResponse(null, { status: 204 }))
    const view = await ask()

    await view.type('secret-pass', 'secret-pass')

    expect(await screen.findByText(ar.users.passwordReset)).toBeTruthy()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(bodies).toEqual([{ password: 'secret-pass' }])
    await waitFor(() => expect(document.activeElement).toBe(view.opener))
  })

  it('shows a refusal and stays open', async () => {
    writes('put', '/api/users/u2/password', () => refuse('password', 'min', { min: 12 }))
    const view = await ask()

    await view.type('secret-pass', 'secret-pass')

    expect(await within(view.dialog).findByText(ar.errors.min.replace('{{min}}', '12'))).toBeTruthy()
  })
})
