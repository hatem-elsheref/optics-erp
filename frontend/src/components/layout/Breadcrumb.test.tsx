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

const show = (route: string, page = <Titled />) =>
  renderApp(
    <AuthContext.Provider value={{ me: makeMe() } as unknown as Auth}>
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
  it('on a screen: the shop links home, the screen is the page and links nowhere', () => {
    show('/suppliers')

    expect(trail().getByRole('link', { name: 'محل' }).getAttribute('href')).toBe('/')
    expect(current().textContent).toBe(ar.nav.suppliers)
    expect(trail().queryByRole('link', { name: ar.nav.suppliers })).toBeNull()
  })

  it('at home the shop is plain text', () => {
    show('/')

    expect(trail().queryByRole('link')).toBeNull()
    expect(current().textContent).toBe(ar.nav.home)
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

  it('links the screen even before the record has loaded its name', () => {
    show('/suppliers/s1', <Titled title={undefined} />)

    expect(trail().getByRole('link', { name: ar.nav.suppliers })).toBeTruthy()
    expect(trail().queryByText((_, node) => node?.getAttribute('aria-current') === 'page')).toBeNull()
  })

  it('never shows a title given on another path', async () => {
    const { router } = renderApp(
      <AuthContext.Provider value={{ me: makeMe() } as unknown as Auth}>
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
    expect(current().textContent).toBe(ar.nav.suppliers)
  })

  it('points its separators the reading way', async () => {
    show('/suppliers/s1', <Titled title="مؤسسة النور" />)
    const nav = screen.getByRole('navigation', { name: ar.shell.breadcrumb })
    expect(nav.querySelector('.lucide-chevron-left')).not.toBeNull()
    expect(nav.querySelector('.lucide-chevron-right')).toBeNull()

    await act(() => i18n.changeLanguage('en'))
    expect(nav.querySelector('.lucide-chevron-right')).not.toBeNull()
    expect(nav.querySelector('.lucide-chevron-left')).toBeNull()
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
