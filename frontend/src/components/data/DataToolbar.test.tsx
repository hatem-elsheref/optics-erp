import { screen, waitFor, within } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import ar from '@/i18n/ar.json'
import { filtersButton, moreFilters } from '@/test/filters'
import { pick } from '@/test/pick'
import { renderApp } from '@/test/render'

import { ColumnsMenu } from './ColumnsMenu'
import type { ColumnsState } from './columns'
import { DataToolbar, ROOMY_TOOLBAR } from './DataToolbar'
import { FilterSelect } from './FilterSelect'

const OPTIONS = [
  { value: 'a', label: 'أ' },
  { value: 'b', label: 'ب' },
]

/** A list's toolbar: kind and status in view, brand behind "Filters". */
function Bar() {
  const [values, setValues] = useState({ kind: '', status: '', brand: '' })
  const set = (changes: Partial<typeof values>) => setValues((now) => ({ ...now, ...changes }))
  const select = (label: string, name: keyof typeof values) => (
    <FilterSelect label={label} value={values[name]} options={OPTIONS} onChange={(value) => set({ [name]: value })} />
  )
  return (
    <DataToolbar
      label={ar.list.filters}
      filtered={Object.values(values).some(Boolean)}
      activeFilters={Object.values(values).filter(Boolean).length}
      onClear={() => setValues({ kind: '', status: '', brand: '' })}
      filters={
        <>
          {select('النوع', 'kind')}
          {select('الحالة', 'status')}
        </>
      }
      moreActive={values.brand ? 1 : 0}
      more={select('الماركة', 'brand')}
    />
  )
}

const group = () => screen.getByRole('group', { name: ar.list.filters })

/** The toolbar measures itself: this is the width it is told (other observers, the pickers', hear nothing). */
function width(px: number) {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      private readonly report: ResizeObserverCallback
      constructor(report: ResizeObserverCallback) {
        this.report = report
      }
      observe(target: Element) {
        if (!(target instanceof HTMLElement) || target.dataset.print !== 'hide') return
        this.report([{ contentRect: { width: px } } as ResizeObserverEntry], this as unknown as ResizeObserver)
      }
      unobserve() {}
      disconnect() {}
    },
  )
}

const phone = () =>
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (media) =>
      ({
        matches: media.includes('max-width'),
        media,
        addEventListener: () => {},
        removeEventListener: () => {},
      }) as unknown as MediaQueryList,
  )

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('list toolbar filters', () => {
  it('shows the primary filters, keeps the rest behind "Filters (n)", and ends with "clear filters"', async () => {
    width(ROOMY_TOOLBAR + 100)
    const { user } = renderApp(<Bar />)

    const inGroup = within(group())
    expect(inGroup.getByRole('button', { name: 'النوع' })).toBeTruthy()
    expect(inGroup.getByRole('button', { name: 'الحالة' })).toBeTruthy()
    expect(inGroup.queryByRole('button', { name: 'الماركة' })).toBeNull()
    const buttons = inGroup.getAllByRole('button')
    expect(buttons.at(-1)!.textContent).toBe(ar.list.clearFilters)
    expect(buttons.at(-2)).toBe(filtersButton())
    expect((buttons.at(-1) as HTMLButtonElement).disabled).toBe(true)

    const panel = await moreFilters(user)
    await pick(user, 'الماركة', 'ب', panel)

    // The count and the tint say a hidden filter is set; Clear is last inside the panel too.
    await waitFor(() => expect(filtersButton().textContent).toContain('1'))
    expect(filtersButton().className).toContain('bg-primary/6')
    const inPanel = within(panel).getAllByRole('button')
    expect(inPanel.at(-1)!.textContent).toBe(ar.list.clearFilters)

    await user.click(inPanel.at(-1)!)
    await waitFor(() => expect(filtersButton().textContent).toBe(ar.list.filters))
  })

  it('with little room puts every filter in the popover, counting them all', async () => {
    width(ROOMY_TOOLBAR - 100)
    const { user } = renderApp(<Bar />)

    expect(within(group()).queryByRole('button', { name: 'النوع' })).toBeNull()
    const panel = await moreFilters(user)
    await pick(user, 'النوع', 'أ', panel)
    await pick(user, 'الماركة', 'ب', panel)
    await waitFor(() => expect(filtersButton().textContent).toContain('2'))
  })

  it('on a phone moves every filter into a bottom sheet with "clear filters" in it', async () => {
    phone()
    const { user } = renderApp(<Bar />)

    await user.click(filtersButton())
    const sheet = within(await screen.findByRole('dialog', { name: ar.list.filters }))
    for (const name of ['النوع', 'الحالة', 'الماركة']) expect(sheet.getByRole('button', { name })).toBeTruthy()
    expect(sheet.getByRole('button', { name: ar.list.clearFilters })).toBeTruthy()
  })
})

describe('columns menu', () => {
  const columns = {
    hideable: [{ id: 'phone', header: 'الموبايل' }],
    changed: false,
    isShown: () => true,
    toggle: () => {},
    reset: () => {},
  } as unknown as ColumnsState<object>

  it('is there on a tablet and up', () => {
    renderApp(<ColumnsMenu columns={columns} />)
    expect(screen.getByRole('button', { name: ar.list.columns })).toBeTruthy()
  })

  it('is not on a phone, where the rows are cards', () => {
    phone()
    renderApp(<ColumnsMenu columns={columns} />)
    expect(screen.queryByRole('button', { name: ar.list.columns })).toBeNull()
  })
})
