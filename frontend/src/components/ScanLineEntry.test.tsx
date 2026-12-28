import { screen, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import ar from '@/i18n/ar.json'
import { branchStore } from '@/lib/branchStore'
import type { VariantLookup } from '@/lib/variants'
import { productOf, productRow, variantOf } from '@/test/catalog'
import { paged } from '@/test/paged'
import { renderApp } from '@/test/render'
import { server, url } from '@/test/server'
import { lookupAnswers, lookupOf } from '@/test/stock'

import { ScanLineEntry } from './ScanLineEntry'

const PLACEHOLDER = 'امسح'

function open(disabled = false) {
  const onAdd = vi.fn<(variant: VariantLookup) => void>()
  const view = renderApp(<ScanLineEntry onAdd={onAdd} placeholder={PLACEHOLDER} disabled={disabled} />)
  return { onAdd, ...view, field: screen.getByPlaceholderText<HTMLInputElement>(PLACEHOLDER) }
}

describe('ScanLineEntry', () => {
  beforeEach(() => branchStore.load('u1', ['b1']))

  it('adds the variant of each scanned barcode and keeps the focus in the field', async () => {
    const asked = lookupAnswers(lookupOf())
    const { user, onAdd, field } = open()
    expect(document.activeElement).toBe(field)

    await user.type(field, '2000000000015{Enter}')
    await user.type(field, '٢٠٠٠٠٠٠٠٠٠٠١٥{Enter}')

    await waitFor(() => expect(onAdd).toHaveBeenCalledTimes(2))
    expect(onAdd.mock.calls[0]![0].id).toBe('v1')
    expect(asked).toEqual(['2000000000015', '2000000000015'])
    expect(field.value).toBe('')
    expect(document.activeElement).toBe(field)
  })

  it('says when no variant has the barcode, until the next scan is typed', async () => {
    lookupAnswers()
    const { user, onAdd, field } = open()

    await user.type(field, '99999999{Enter}')

    expect((await screen.findByRole('alert')).textContent).toContain(ar.scan.notFound)
    expect(onAdd).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(field)
    await user.type(field, '2')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('searches by name and adds the picked variant with the keyboard', async () => {
    const queries: (string | null)[] = []
    server.use(
      http.get(url('/api/products'), ({ request }) => {
        queries.push(new URL(request.url).searchParams.get('q'))
        expect(request.headers.get('X-Branch-Id')).toBe('b1')
        return paged([productRow()])
      }),
      http.get(url('/api/products/p1'), () =>
        HttpResponse.json({
          data: productOf({
            variants: [variantOf(), variantOf({ id: 'v2', label: 'Gold', quantity_here: 1 })],
          }),
        }),
      ),
    )
    const { user, onAdd, field } = open()

    await user.type(field, 'راي')
    await screen.findByRole('option', { name: /RB5154/ })
    await user.keyboard('{Enter}')
    await screen.findByRole('option', { name: /Gold/ })
    await user.keyboard('{ArrowDown}{Enter}')

    expect(onAdd).toHaveBeenCalledTimes(1)
    expect(onAdd.mock.calls[0]![0]).toMatchObject({
      id: 'v2',
      quantity_here: 1,
      product: { id: 'p1', name: 'راي بان RB5154' },
    })
    expect(queries.at(-1)).toBe('راي')
    expect(screen.queryByRole('listbox')).toBeNull()
    expect(field.value).toBe('')
    expect(document.activeElement).toBe(field)
  })

  it('adds a product with a single variant straight from the results', async () => {
    server.use(
      http.get(url('/api/products'), () => paged([productRow({ variants_count: 1 })])),
      http.get(url('/api/products/p1'), () => HttpResponse.json({ data: productOf() })),
    )
    const { user, onAdd, field } = open()

    await user.type(field, 'راي')
    await user.click(await screen.findByRole('option', { name: /RB5154/ }))

    await waitFor(() => expect(onAdd).toHaveBeenCalledTimes(1))
    expect(document.activeElement).toBe(field)
  })

  it('takes nothing while disabled', () => {
    const { field } = open(true)
    expect(field.disabled).toBe(true)
  })
})
