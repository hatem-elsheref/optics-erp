import { screen, within } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { DatePicker } from '@/components/ui/date-picker'
import { DateRangePicker, type DayRange } from '@/components/ui/date-range-picker'
import { DateTimePicker } from '@/components/ui/date-time-picker'
import { TimePicker } from '@/components/ui/time-picker'
import ar from '@/i18n/ar.json'
import { renderApp } from '@/test/render'

function Shown({ value }: { value: string }) {
  return <output>{value}</output>
}

function Time({ cycle }: { cycle?: 12 | 24 }) {
  const [value, setValue] = useState('')
  return (
    <>
      <TimePicker aria-label="الموعد" value={value} onChange={setValue} cycle={cycle} min="08:00" max="22:00" />
      <Shown value={value} />
    </>
  )
}

const field = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'الموعد' })
const kept = () => screen.getByRole('status').textContent

describe('TimePicker', () => {
  it('reads what is typed, with ص/م, and shows it on a 12-hour clock', async () => {
    const { user } = renderApp(<Time />)
    expect(field().placeholder).toBe(ar.pickers.timeExample12)

    await user.type(field(), '2:30 م{Enter}')
    expect(kept()).toBe('14:30')
    expect(field().value).toBe('2:30 م')

    await user.clear(field())
    await user.type(field(), '930{Enter}')
    expect(kept()).toBe('09:30')
  })

  it('goes back to the last time when it cannot read the text or it is out of range', async () => {
    const { user } = renderApp(<Time />)
    await user.type(field(), '10:00 ص{Enter}')
    await user.clear(field())
    await user.type(field(), 'later')
    await user.tab()
    expect(kept()).toBe('10:00')
    expect(field().value).toBe('10:00 ص')

    await user.clear(field())
    await user.type(field(), '23:30{Enter}')
    expect(kept()).toBe('10:00')
  })

  it('picks from hour, minute and period lists, leaving out times past the limits', async () => {
    const { user } = renderApp(<Time />)
    await user.type(field(), '9:00 ص{Enter}')
    await user.click(field())
    const list = (name: string) => within(screen.getByRole('group', { name }))

    await user.click(list(ar.pickers.period).getByRole('button', { name: 'م' }))
    expect(kept()).toBe('21:00')
    await user.click(list(ar.pickers.minutes).getByRole('button', { name: '30' }))
    expect(kept()).toBe('21:30')
    await user.click(list(ar.pickers.hours).getByRole('button', { name: '7' }))
    expect(kept()).toBe('19:30')
    expect(list(ar.pickers.hours).getByRole('button', { name: '7' }).getAttribute('aria-pressed')).toBe('true')
    // 11:30 م is past 22:00.
    expect(list(ar.pickers.hours).getByRole<HTMLButtonElement>('button', { name: '11' }).disabled).toBe(true)
  })

  it('steps by the list minutes with the arrows, and shows 24 hours when asked', async () => {
    const { user } = renderApp(<Time cycle={24} />)
    await user.type(field(), '1400')
    await user.keyboard('{ArrowUp}')
    expect(kept()).toBe('14:05')
    expect(field().value).toBe('14:05')
    await user.keyboard('{ArrowDown}{ArrowDown}')
    expect(kept()).toBe('13:55')
  })
})

describe('DatePicker', () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-27T10:00:00Z') }))
  afterEach(() => void vi.useRealTimers())

  function Day() {
    const [value, setValue] = useState('')
    return (
      <>
        <DatePicker aria-label="الاستلام" value={value} onChange={setValue} min="2026-12-10" clearable />
        <Shown value={value} />
      </>
    )
  }

  it('picks a day as a bare date, keeps days before min out of reach, and clears', async () => {
    const { user } = renderApp(<Day />)
    await user.click(screen.getByRole('button', { name: 'الاستلام' }))
    const grid = screen.getByRole('grid')
    expect(within(grid).getByText('5').closest('button')!.disabled).toBe(true)

    await user.click(within(grid).getByText('20'))
    expect(kept()).toBe('2026-12-20')
    expect(screen.getByRole('button', { name: 'الاستلام' }).textContent).toContain('20 ديسمبر 2026')

    await user.click(screen.getByRole('button', { name: ar.pickers.clearDate }))
    expect(kept()).toBe('')
  })
})

describe('DateRangePicker', () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-27T10:00:00Z') }))
  afterEach(() => void vi.useRealTimers())

  function Range() {
    const [value, setValue] = useState<DayRange>({ from: '', to: '' })
    return (
      <>
        <DateRangePicker value={value} onChange={setValue} />
        <Shown value={`${value.from}/${value.to}`} />
      </>
    )
  }

  it.each([
    ['yesterday', '2026-12-26/2026-12-26'],
    ['last7', '2026-12-21/2026-12-27'],
    ['thisMonth', '2026-12-01/2026-12-27'],
    ['lastMonth', '2026-11-01/2026-11-30'],
  ] as const)('offers %s by the Cairo calendar', async (preset, range) => {
    const { user } = renderApp(<Range />)
    await user.click(screen.getByRole('button', { name: ar.list.dates }))
    await user.click(screen.getByRole('button', { name: ar.list[preset] }))
    expect(kept()).toBe(range)
  })
})

describe('DateTimePicker', () => {
  function Moment() {
    const [value, setValue] = useState('2026-12-27T12:30:00Z')
    return (
      <>
        <DateTimePicker aria-label="الموعد" value={value} onChange={setValue} />
        <Shown value={value} />
      </>
    )
  }

  it('shows and changes the moment as Cairo wall time', async () => {
    const { user } = renderApp(<Moment />)
    const time = screen.getByRole<HTMLInputElement>('textbox', { name: ar.pickers.time })
    expect(time.value).toBe('2:30 م')

    await user.clear(time)
    await user.type(time, '4:15 م{Enter}')
    expect(kept()).toBe('2026-12-27T16:15:00+02:00')
  })
})
