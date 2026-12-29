import { screen, within } from '@testing-library/react'
import { http } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'

import { AppRoutes } from '@/AppRoutes'
import ar from '@/i18n/ar.json'
import { setAppearance } from '@/lib/appearance'

import { listBrandsAnswer, productOf, showProduct, stockMe } from './catalog'

import { customerOf, showCustomer } from './customers'
import { csrf, makeMe, signedIn } from './me'
import { examinersAre, recorderMe } from './prescriptions'
import { renderApp } from './render'
import { rowAction } from './rowMenu'
import { paged } from './paged'
import { server, url } from './server'
import { buyerMe, listSuppliers, outstandingAre, showSupplier, supplierOf } from './suppliers'

/** Every text field on screen that has no placeholder (colour pickers, checkboxes and the like do not count). */
function bare(root: HTMLElement = document.body): string[] {
  const fields = root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
    'input:not([type=checkbox]):not([type=radio]):not([type=color]):not([type=hidden]):not([type=file]), textarea',
  )
  return [...fields].filter((field) => !field.placeholder.trim()).map((field) => field.name || field.id)
}

/**
 * Lint-ish: every text control in the source is given a placeholder in the same element (`placeholder=` or the
 * search box's label). Catches a new form that forgets one.
 */
describe('placeholders', () => {
  const sources = import.meta.glob<string>('/src/**/*.tsx', { query: '?raw', import: 'default', eager: true })

  it('are written on every <Input>, <PasswordInput> and <Textarea> in the source', () => {
    const missing: string[] = []
    for (const [file, text] of Object.entries(sources)) {
      if (file.endsWith('.test.tsx') || file.includes('/components/ui/')) continue
      for (const match of text.matchAll(/<(Input|PasswordInput|Textarea)\b([\s\S]*?)\/?>/g)) {
        if (!/placeholder=/.test(match[2]!)) missing.push(`${file}: <${match[1]}>`)
      }
    }
    expect(missing).toEqual([])
  })

  beforeEach(() => void server.use(csrf()))

  it('show on the sign-in form', async () => {
    renderApp(<AppRoutes />, { route: '/login' })
    await screen.findByLabelText(ar.auth.login)
    expect(bare()).toEqual([])
  })

  it('show on forgot password and on choosing a password', async () => {
    const forgot = renderApp(<AppRoutes />, { route: '/forgot-password' })
    await screen.findByLabelText(ar.auth.login)
    expect(bare()).toEqual([])
    forgot.unmount()

    signedIn(makeMe({ must_change_password: true }))
    renderApp(<AppRoutes />, { route: '/change-password' })
    await screen.findByLabelText(ar.choose.current)
    expect(bare()).toEqual([])
  })

  it('show on the profile, the branch and customer forms and the custom theme colour', async () => {
    signedIn(makeMe())
    server.use(http.get(url('/api/branches'), () => paged([])))
    const profile = renderApp(<AppRoutes />, { route: '/profile' })
    await screen.findByLabelText(ar.profile.currentPassword)
    expect(bare()).toEqual([])
    profile.unmount()

    const branches = renderApp(<AppRoutes />, { route: '/branches' })
    await branches.user.click(await screen.findByRole('button', { name: ar.branches.add }))
    expect(bare(await screen.findByRole('dialog'))).toEqual([])
    branches.unmount()

    server.use(http.get(url('/api/customers'), () => paged([])))
    signedIn(makeMe({ permissions: ['customers.view', 'customers.manage'] }))
    const customers = renderApp(<AppRoutes />, { route: '/customers' })
    await customers.user.click(await screen.findByRole('button', { name: ar.customers.add }))
    expect(bare(await screen.findByRole('dialog'))).toEqual([])
    customers.unmount()

    setAppearance({ theme: '#123456' })
    renderApp(<AppRoutes />, { route: '/settings' })
    within(await screen.findByRole('radiogroup', { name: ar.settings.theme.title }))
    expect(bare()).toEqual([])
  })

  it('show on the product form, the power grid and a variant’s sheet', async () => {
    signedIn(stockMe(['products.view', 'products.manage']))
    listBrandsAnswer()
    showProduct(productOf())
    const form = renderApp(<AppRoutes />, { route: '/products/new' })
    for (const kind of ['frame', 'solution', 'contact_lens'] as const) {
      await form.user.click(await screen.findByRole('radio', { name: ar.catalog.kinds[kind] }))
      expect(bare()).toEqual([])
    }
    await form.user.click(screen.getByRole('button', { name: ar.catalog.grid.open }))
    expect(bare(await screen.findByRole('dialog'))).toEqual([])
    form.unmount()

    const page = renderApp(<AppRoutes />, { route: '/products/p1?tab=variants' })
    const table = await screen.findByRole('table', { name: ar.catalog.tabs.variants })
    await rowAction(page.user, within(table).getByText(/Black/).closest('tr')!, ar.common.edit)
    expect(bare(await screen.findByRole('dialog'))).toEqual([])
  })

  it('show on the prescription form, glasses and contact lenses', async () => {
    signedIn(recorderMe(true))
    showCustomer(customerOf({ id: 'c1' }))
    examinersAre({ id: 'u1', name: 'منى' })
    const { user } = renderApp(<AppRoutes />, { route: '/customers/c1/prescriptions/new' })
    await screen.findByRole('heading', { level: 1, name: ar.prescriptions.form.titleNew })
    expect(bare()).toEqual([])
    await user.click(screen.getByRole('radio', { name: ar.prescriptions.form.external }))
    await user.click(screen.getByRole('radio', { name: ar.prescriptions.form.pdMono }))
    await user.click(screen.getByRole('tab', { name: ar.prescriptions.kinds.contact }))
    expect(bare()).toEqual([])
  })

  it('show on the supplier form and the opening balance', async () => {
    signedIn(buyerMe())
    listSuppliers()
    const list = renderApp(<AppRoutes />, { route: '/suppliers' })
    await list.user.click(await screen.findByRole('button', { name: ar.suppliers.add }))
    expect(bare(await screen.findByRole('dialog'))).toEqual([])
    list.unmount()

    showSupplier(supplierOf())
    outstandingAre([])
    const page = renderApp(<AppRoutes />, { route: '/suppliers/s1' })
    await page.user.click(await screen.findByRole('button', { name: ar.suppliers.overview.opening }))
    expect(bare(await screen.findByRole('dialog'))).toEqual([])
  })
})
