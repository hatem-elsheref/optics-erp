import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'

import { AppRoutes } from '@/AppRoutes'
import ar from '@/i18n/ar.json'
import { brandsFixture, listBrandsAnswer, stockMe } from '@/test/catalog'
import { csrf, signedIn } from '@/test/me'
import { paged } from '@/test/paged'
import { pick } from '@/test/pick'
import { renderApp } from '@/test/render'
import { server, url } from '@/test/server'

const brands = ar.catalog.brands

async function openBrands(permissions: string[]) {
  signedIn(stockMe(permissions))
  const view = renderApp(<AppRoutes />, { route: '/products' })
  await view.user.click(await screen.findByRole('button', { name: brands.title }))
  const sheet = await screen.findByRole('dialog', { name: brands.title })
  await within(sheet).findByText('Ray-Ban')
  return { ...view, sheet }
}

describe('the brands sheet', () => {
  beforeEach(() => {
    listBrandsAnswer()
    server.use(
      csrf(),
      http.get(url('/api/products'), () => paged([])),
    )
  })

  it('lists each brand with the kinds it is for; a viewer cannot change them', async () => {
    const { sheet } = await openBrands(['products.view'])

    const rayban = within(sheet).getByText('Ray-Ban').closest('li')!
    expect(within(rayban).getByText(ar.catalog.kinds.frame)).toBeTruthy()
    expect(within(rayban).getByText(ar.catalog.kinds.sunglasses)).toBeTruthy()
    expect(within(sheet).queryByRole('button', { name: brands.add })).toBeNull()
    expect(within(sheet).queryByRole('button', { name: brands.editOf.replace('{{name}}', 'Ray-Ban') })).toBeNull()
  })

  it('changes the kinds of a brand', async () => {
    let sent: unknown
    server.use(
      http.patch(url('/api/brands/br1'), async ({ request }) => {
        sent = await request.json()
        const changed = { id: 'br1', name: 'Ray-Ban', kinds: ['frame', 'sunglasses', 'accessory'] as const }
        listBrandsAnswer([brandsFixture[0]!, { ...changed, kinds: [...changed.kinds] }])
        return HttpResponse.json({ data: changed })
      }),
    )
    const { user, sheet } = await openBrands(['products.view', 'products.manage'])

    await user.click(within(sheet).getByRole('button', { name: brands.editOf.replace('{{name}}', 'Ray-Ban') }))
    const form = await screen.findByRole('dialog', { name: brands.editTitle })
    await pick(user, brands.kinds, ar.catalog.kinds.accessory, form)
    await user.click(within(form).getByRole('button', { name: ar.common.save }))

    await waitFor(() => expect(sent).toEqual({ kinds: ['frame', 'sunglasses', 'accessory'] }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: brands.editTitle })).toBeNull())
    const rayban = within(sheet).getByText('Ray-Ban').closest('li')!
    expect(await within(rayban).findByText(ar.catalog.kinds.accessory)).toBeTruthy()
  })

  it('keeps at least one kind', async () => {
    const { user, sheet } = await openBrands(['products.view', 'products.manage'])

    await user.click(within(sheet).getByRole('button', { name: brands.add }))
    const form = await screen.findByRole('dialog', { name: brands.newTitle })
    await user.type(within(form).getByLabelText(brands.name), 'Oakley')
    await user.click(within(form).getByRole('button', { name: ar.common.save }))

    expect(await within(form).findAllByText(ar.errors.required)).toHaveLength(1)
  })
})
