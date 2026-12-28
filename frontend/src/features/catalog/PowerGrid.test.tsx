import { screen, waitFor, within } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'

import { AppRoutes } from '@/AppRoutes'
import ar from '@/i18n/ar.json'
import { listBrandsAnswer, productOf, showProduct, stockMe } from '@/test/catalog'
import { csrf, signedIn } from '@/test/me'
import { renderApp } from '@/test/render'
import { server, url } from '@/test/server'

const lens = productOf({ id: 'p9', kind: 'spectacle_lens', variants: [] })

async function openGrid() {
  const app = renderApp(<AppRoutes />, { route: '/products/new' })
  await app.user.click(await screen.findByRole('radio', { name: ar.catalog.kinds.spectacle_lens }))
  await app.user.type(screen.getByLabelText(ar.catalog.name), 'عدسة 1.56')
  await app.user.type(screen.getByLabelText(ar.catalog.price), '300')
  await app.user.click(screen.getByRole('button', { name: ar.catalog.grid.open }))
  return { ...app, dialog: within(await screen.findByRole('dialog')) }
}

async function fill(user: UserEvent, dialog: ReturnType<typeof within>, values: Record<string, string>) {
  for (const [label, value] of Object.entries(values)) {
    const field = dialog.getByLabelText(label)
    await user.clear(field)
    await user.type(field, value)
  }
}

const says = (n: number) => ar.catalog.grid.count.replace('{{n}}', String(n))

describe('the power grid', () => {
  beforeEach(() => {
    signedIn(stockMe(['products.view', 'products.manage']))
    listBrandsAnswer()
    server.use(csrf())
  })

  it('counts 27 for −1..+1 by 0..−0.50, asks for the axis, and is sent once the product is saved', async () => {
    let sent: unknown
    server.use(
      http.post(url('/api/products'), () => HttpResponse.json({ data: lens }, { status: 201 })),
      http.post(url('/api/products/p9/variants'), async ({ request }) => {
        sent = await request.json()
        return HttpResponse.json({ data: [], meta: { created: 25, skipped: 2 } }, { status: 201 })
      }),
    )
    showProduct(lens)
    const { user, dialog, router } = await openGrid()

    await fill(user, dialog, {
      [ar.catalog.grid.sphFrom]: '-1',
      [ar.catalog.grid.sphTo]: '+1',
      [ar.catalog.grid.cylFrom]: '0',
      [ar.catalog.grid.cylTo]: '-0.50',
    })
    expect(dialog.getByText(says(27))).toBeTruthy()

    await user.click(dialog.getByRole('button', { name: ar.catalog.grid.add }))
    expect(dialog.getByText(ar.errors.required)).toBeTruthy()
    await fill(user, dialog, { [ar.catalog.grid.axis]: '90' })
    await user.click(dialog.getByRole('button', { name: ar.catalog.grid.add }))

    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByText(says(27))).toBeTruthy()
    const summary = screen.getByText('SPH −1.00 … +1.00 · CYL 0.00 … −0.50 · AXIS 90')
    expect(summary.getAttribute('dir')).toBe('ltr')
    await user.click(screen.getByRole('button', { name: ar.catalog.form.save }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/products/p9'))
    expect(sent).toEqual({
      grid: { sph_from: '-1.00', sph_to: '1.00', cyl_from: '0.00', cyl_to: '-0.50', axis: '90' },
    })
    const toast = ar.catalog.form.savedVariants.replace('{{created}}', '25').replace('{{skipped}}', '2')
    expect(await screen.findByText(toast)).toBeTruthy()
  })

  it('refuses 1,001 powers before sending anything', async () => {
    const { user, dialog } = await openGrid()

    await fill(user, dialog, {
      [ar.catalog.grid.sphFrom]: '-17.75',
      [ar.catalog.grid.sphTo]: '17.75',
      [ar.catalog.grid.cylFrom]: '0',
      [ar.catalog.grid.cylTo]: '-1.50',
      [ar.catalog.grid.axis]: '90',
    })

    expect(dialog.getByText(says(1001))).toBeTruthy()
    expect(dialog.getByText(ar.errors.grid_too_large.replace('{{max}}', '1000'))).toBeTruthy()
    await user.click(dialog.getByRole('button', { name: ar.catalog.grid.add }))
    expect(screen.getByRole('dialog')).toBeTruthy()
  })
})
