import { act, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Route, Routes } from 'react-router'

import ar from '@/i18n/ar.json'
import i18n from '@/i18n'
import { AuthContext, type Auth } from '@/lib/session'
import { makeMe } from '@/test/me'
import { renderApp } from '@/test/render'

import { Breadcrumb } from './Breadcrumb'
import { usePageTitle, type Crumb } from './pageTitle'

function Titled({ title, parents }: { title?: string; parents?: Crumb[] }) {
  usePageTitle(title, parents)
  return null
}

const everything = () => true

const show = (route: string, page = <Titled />, can: (permission: string) => boolean = everything) =>
  renderApp(
    <AuthContext.Provider value={{ me: makeMe(), can } as unknown as Auth}>
      <Breadcrumb />
      <Routes>
        <Route path="*" element={page} />
      </Routes>
    </AuthContext.Provider>,
    { route },
  )

const trail = () => within(screen.getByRole('navigation', { name: ar.shell.breadcrumb }))
const current = () => trail().getByText((_, node) => node?.getAttribute('aria-current') === 'page')

describe('breadcrumb', () => {
  it('on a top-level screen: only the shop, as a quiet label; the heading names the screen, not the trail', () => {
    show('/suppliers')

    expect(trail().queryByRole('link')).toBeNull()
    expect(trail().queryByText(ar.nav.suppliers)).toBeNull()
    expect(trail().getByText('محل').className).toContain('text-muted-foreground')
    // Nothing on a phone.
    expect(screen.getByRole('navigation', { name: ar.shell.breadcrumb }).className).toContain('max-lg:hidden')
  })

  it('at home the shop is plain text too', () => {
    show('/')

    expect(trail().queryByRole('link')).toBeNull()
    expect(trail().queryByText(ar.nav.home)).toBeNull()
    expect(trail().getByText('محل')).toBeTruthy()
  })

  it('on a page that named itself: the shop links home, then the screen, then the page', () => {
    show('/suppliers/s1', <Titled title="النور" />)

    expect(trail().getByRole('link', { name: 'محل' }).getAttribute('href')).toBe('/')
    expect(current().textContent).toBe('النور')
  })

  it('on a record: the screen links to its list and the record names itself, truncated, isolated', () => {
    show('/suppliers/s1', <Titled title="مؤسسة النور للبصريات وفروعها في القاهرة الكبرى" />)

    expect(trail().getByRole('link', { name: ar.nav.suppliers }).getAttribute('href')).toBe('/suppliers')
    const page = current()
    expect(page.textContent).toBe('مؤسسة النور للبصريات وفروعها في القاهرة الكبرى')
    expect(page.className).toContain('truncate')
    expect(page.querySelector('[dir="auto"]')).not.toBeNull()
    expect(page.querySelector('bdi')).toBeNull()
  })

  it('puts a screen inside another and the steps a page names before the page', () => {
    show(
      '/stock/adjustments/a1',
      <Titled title="ADJ-MAA-2026-000001" parents={[{ label: 'التسويات', to: '/stock/adjustments' }]} />,
    )

    const links = trail()
      .getAllByRole('link')
      .map((link) => [link.textContent, link.getAttribute('href')])
    expect(links).toEqual([
      ['محل', '/'],
      [ar.nav.stock, '/stock'],
      ['التسويات', '/stock/adjustments'],
    ])
    expect(current().textContent).toBe('ADJ-MAA-2026-000001')
  })

  it('lists a screen inside another under it: stock, then transfers', () => {
    show('/stock/transfers')

    expect(trail().getByRole('link', { name: ar.nav.stock }).getAttribute('href')).toBe('/stock')
    expect(current().textContent).toBe(ar.nav.transfers)
  })

  it('leaves out an outer screen the person may not open', () => {
    show('/stock/transfers', <Titled />, (permission) => permission === 'stock.transfer')

    expect(trail().queryByRole('link', { name: ar.nav.stock })).toBeNull()
    // With nothing above it, it reads as a top-level screen: the shop only.
    expect(trail().queryByText(ar.nav.transfers)).toBeNull()
    expect(trail().getByText('محل')).toBeTruthy()
  })

  it('on a phone gives the way back a finger-sized link with an arrow pointing back', async () => {
    show('/suppliers/s1', <Titled title="مؤسسة النور" />)
    const back = trail().getByRole('link', { name: ar.nav.suppliers })
    expect(back.className.split(' ')).toEqual(expect.arrayContaining(['max-lg:min-h-10', 'max-lg:px-2']))
    expect(back.querySelector('.lucide-chevron-right')).not.toBeNull()

    await act(() => i18n.changeLanguage('en'))
    expect(back.querySelector('.lucide-chevron-left')).not.toBeNull()
  })

  it('links the screen even before the record has loaded its name', () => {
    show('/suppliers/s1', <Titled title={undefined} />)

    expect(trail().getByRole('link', { name: ar.nav.suppliers })).toBeTruthy()
    expect(trail().queryByText((_, node) => node?.getAttribute('aria-current') === 'page')).toBeNull()
  })

  it('never shows a title given on another path', async () => {
    const { router } = renderApp(
      <AuthContext.Provider value={{ me: makeMe(), can: everything } as unknown as Auth}>
        <Breadcrumb />
        <Routes>
          <Route path="/suppliers/:id" element={<Titled title="مؤسسة النور" />} />
          <Route path="*" element={null} />
        </Routes>
      </AuthContext.Provider>,
      { route: '/suppliers/s1' },
    )
    expect(current().textContent).toBe('مؤسسة النور')

    await act(() => router.navigate('/suppliers'))
    expect(trail().queryByText('مؤسسة النور')).toBeNull()
    expect(trail().getByText('محل')).toBeTruthy()
  })

  it('points its separators the reading way', async () => {
    show('/suppliers/s1', <Titled title="مؤسسة النور" />)
    const nav = screen.getByRole('navigation', { name: ar.shell.breadcrumb })
    // The separators only: the way back on a phone points the other way.
    const separator = (name: string) => nav.querySelector(`li[aria-hidden] .lucide-chevron-${name}`)
    expect(separator('left')).not.toBeNull()
    expect(separator('right')).toBeNull()

    await act(() => i18n.changeLanguage('en'))
    expect(separator('right')).not.toBeNull()
    expect(separator('left')).toBeNull()
  })

  it('on a phone keeps only the last link and the page: the shop and outer steps hide below lg', () => {
    show(
      '/stock/adjustments/a1',
      <Titled title="ADJ-MAA-2026-000001" parents={[{ label: 'التسويات', to: '/stock/adjustments' }]} />,
    )

    const hidden = (name: string) =>
      trail().getByRole('link', { name }).closest('li')?.className.split(' ').includes('max-lg:hidden')
    expect(hidden(ar.nav.stock)).toBe(true)
    expect(hidden('التسويات')).toBe(false)
    expect(trail().getByRole('link', { name: 'محل' }).closest('li')?.className.split(' ')).toEqual(
      expect.arrayContaining(['hidden', 'lg:block']),
    )
  })
})
