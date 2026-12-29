import { act, screen, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { useState } from 'react'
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

  /** A one-variant product whose answer waits until `answer()`. */
  function slowProduct() {
    const asked: number[] = []
    let answer = () => {}
    const gate = new Promise<void>((resolve) => (answer = resolve))
    const answered = vi.fn()
    server.use(
      http.get(url('/api/products'), () => paged([productRow({ variants_count: 1 })])),
      http.get(url('/api/products/p1'), async () => {
        asked.push(1)
        await gate
        answered()
        return HttpResponse.json({ data: productOf() })
      }),
    )
    /** Lets the answer through and gives it time to be handled. */
    const settle = async () => {
      answer()
      await waitFor(() => expect(answered).toHaveBeenCalled())
      await act(() => new Promise((resolve) => setTimeout(resolve, 50)))
    }
    return { asked, settle }
  }

  it('holds Save while a picked product’s variants load, then has the line in', async () => {
    const { settle } = slowProduct()
    const onAdd = vi.fn<(variant: VariantLookup) => void>()
    const saved = vi.fn<(lines: number) => void>()
    function Document() {
      const [waiting, setWaiting] = useState(false)
      return (
        <form
          onSubmit={(event) => {
            event.preventDefault()
            if (!waiting) saved(onAdd.mock.calls.length)
          }}
        >
          <ScanLineEntry onAdd={onAdd} onPending={setWaiting} placeholder={PLACEHOLDER} />
          <button type="submit" aria-disabled={waiting || undefined}>
            save
          </button>
        </form>
      )
    }
    const { user } = renderApp(<Document />)
    await user.type(screen.getByPlaceholderText(PLACEHOLDER), 'راي')
    await user.click(await screen.findByRole('option', { name: /RB5154/ }))
    const save = screen.getByRole('button', { name: 'save' })

    expect(save.getAttribute('aria-disabled')).toBe('true')
    await user.click(save)
    expect(saved).not.toHaveBeenCalled()
    await settle()

    expect(onAdd).toHaveBeenCalledTimes(1)
    await user.click(save)
    expect(saved).toHaveBeenCalledWith(1)
  })

  it('adds once however often a product is picked while its variants load', async () => {
    const { asked, settle } = slowProduct()
    const { user, onAdd, field } = open()
    await user.type(field, 'راي')
    const found = await screen.findByRole('option', { name: /RB5154/ })

    await user.keyboard('{Enter}{Enter}')
    await user.click(found)
    await settle()

    expect(onAdd).toHaveBeenCalledTimes(1)
    expect(asked).toHaveLength(1)
  })

  it.each([
    ['Escape', '{Escape}', 'راي'],
    ['more typing', ' 2000', 'راي 2000'],
  ])('drops a late answer after %s, leaving what is typed', async (_name, keys, left) => {
    const { settle } = slowProduct()
    const { user, onAdd, field } = open()
    await user.type(field, 'راي')
    await screen.findByRole('option', { name: /RB5154/ })
    await user.keyboard('{Enter}')

    await user.keyboard(keys)
    await settle()

    expect(onAdd).not.toHaveBeenCalled()
    expect(field.value).toBe(left)
  })

  it('drops a late answer once the field is left', async () => {
    const { settle } = slowProduct()
    const { user, onAdd, field } = open()
    await user.type(field, 'راي')
    await screen.findByRole('option', { name: /RB5154/ })
    await user.keyboard('{Enter}')

    await user.tab()
    await settle()

    expect(onAdd).not.toHaveBeenCalled()
    expect(screen.queryByRole('listbox')).toBeNull()
  })

  it('says a failed search failed, not that there is nothing, and tries again on Enter', async () => {
    let calls = 0
    server.use(
      http.get(url('/api/products'), () => {
        calls += 1
        return calls === 1 ? HttpResponse.json({ message: 'Server Error' }, { status: 500 }) : paged([productRow()])
      }),
    )
    const { user, field } = open()

    await user.type(field, 'راي')

    expect((await screen.findByRole('alert')).textContent).toBe(ar.errors.unknown)
    expect(screen.queryByText(ar.list.noResults)).toBeNull()
    await user.keyboard('{Enter}')
    expect(await screen.findByRole('option', { name: /RB5154/ })).toBeTruthy()
  })

  it('takes nothing while disabled', () => {
    const { field } = open(true)
    expect(field.disabled).toBe(true)
  })

  /** `GET /api/variants/lookup` answers each barcode only when told to. */
  function heldLookups() {
    const held = new Map<string, () => void>()
    server.use(
      http.get(url('/api/variants/lookup'), async ({ request }) => {
        const barcode = new URL(request.url).searchParams.get('barcode') ?? ''
        await new Promise<void>((resolve) => held.set(barcode, resolve))
        return HttpResponse.json({ data: lookupOf({ id: barcode, barcode }) })
      }),
    )
    const answer = async (barcode: string) => {
      await waitFor(() => expect(held.has(barcode)).toBe(true))
      held.get(barcode)!()
      await act(() => new Promise((resolve) => setTimeout(resolve, 50)))
    }
    return { held, answer }
  }

  it('adds in the order scanned, however the answers come back', async () => {
    const { held, answer } = heldLookups()
    const { user, onAdd, field } = open()

    await user.type(field, '11111111{Enter}22222222{Enter}')
    await waitFor(() => expect(held.size).toBe(2))
    await answer('22222222')
    expect(onAdd).not.toHaveBeenCalled()
    await answer('11111111')

    await waitFor(() => expect(onAdd.mock.calls.map(([v]) => v.id)).toEqual(['11111111', '22222222']))
  })

  it('ignores a lookup answered after it is gone', async () => {
    const { answer } = heldLookups()
    const { user, onAdd, field, unmount } = open()
    await user.type(field, '11111111{Enter}')

    unmount()
    await answer('11111111')

    expect(onAdd).not.toHaveBeenCalled()
  })

  it('still adds the next scan after adding one threw', async () => {
    lookupAnswers(lookupOf())
    const { user, onAdd, field } = open()
    onAdd.mockImplementationOnce(() => {
      throw new Error('boom')
    })

    await user.type(field, '2000000000015{Enter}')
    await user.type(field, '2000000000015{Enter}')

    await waitFor(() => expect(onAdd).toHaveBeenCalledTimes(2))
    expect(await screen.findByText(ar.errors.unknown)).toBeTruthy()
  })

  it('picks from the listed rows on Enter though a refetch failed', async () => {
    let calls = 0
    server.use(
      http.get(url('/api/products'), () => {
        calls += 1
        return calls === 1
          ? paged([productRow({ variants_count: 1 })])
          : HttpResponse.json({ message: 'Server Error' }, { status: 500 })
      }),
      http.get(url('/api/products/p1'), () => HttpResponse.json({ data: productOf() })),
    )
    const { user, onAdd, field, client } = open()
    await user.type(field, 'راي')
    await screen.findByRole('option', { name: /RB5154/ })
    await act(() => client.refetchQueries())

    await user.keyboard('{Enter}')

    await waitFor(() => expect(onAdd).toHaveBeenCalledTimes(1))
    expect(calls).toBe(2)
  })
})
