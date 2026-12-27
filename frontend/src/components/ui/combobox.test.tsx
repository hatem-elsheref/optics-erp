import { screen, waitFor } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'

import { Combobox } from '@/components/ui/combobox'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { MultiCombobox } from '@/components/ui/multi-combobox'
import { Select } from '@/components/ui/select'
import { renderApp } from '@/test/render'

const people = [
  { value: 'u1', label: 'أحمد علي', hint: '@ahmed', group: 'الفرع' },
  { value: 'u2', label: 'سارة', hint: '@sara', group: 'الفرع' },
  { value: 'u3', label: 'Mona', hint: '@mona', group: 'المحل' },
]

function One({ inDialog = false, clearable = false }: { inDialog?: boolean; clearable?: boolean }) {
  const [value, setValue] = useState('')
  const box = (
    <>
      <Combobox
        aria-label="من"
        value={value}
        onChange={setValue}
        placeholder="اختر"
        options={people}
        clearable={clearable}
      />
      <output>{value}</output>
    </>
  )
  if (!inDialog) return box
  return (
    <Dialog open onOpenChange={() => {}}>
      <DialogContent aria-describedby={undefined}>
        <DialogTitle>حوار</DialogTitle>
        {box}
      </DialogContent>
    </Dialog>
  )
}

const labels = () =>
  screen.queryAllByRole('option').map((item) => item.querySelector('[data-option-label]')?.textContent)

describe('Combobox', () => {
  it('filters as you type, folding Arabic letter forms, and shows group titles', async () => {
    const { user } = renderApp(<One />)
    await user.click(screen.getByRole('combobox', { name: 'من' }))
    expect(labels()).toEqual(['أحمد علي', 'سارة', 'Mona'])
    expect(screen.getByText('المحل')).toBeTruthy()

    await user.type(screen.getByRole('combobox', { name: 'من' }), 'احمد')
    expect(labels()).toEqual(['أحمد علي'])
    await user.clear(screen.getByRole('combobox', { name: 'من' }))
    await user.type(screen.getByRole('combobox', { name: 'من' }), 'sara')
    expect(labels()).toEqual(['سارة'])
  })

  it('picks with the arrow keys and Enter, and clears with ×', async () => {
    const { user } = renderApp(<One clearable />)
    await user.click(screen.getByRole('combobox', { name: 'من' }))
    // The first option is active as the list opens.
    await user.keyboard('{ArrowDown}{Enter}')
    expect(screen.getByRole('status').textContent).toBe('u2')

    await user.click(screen.getByRole('button', { name: 'مسح الاختيار' }))
    expect(screen.getByRole('status').textContent).toBe('')
  })

  it('says when nothing matches', async () => {
    const { user } = renderApp(<One />)
    await user.type(screen.getByRole('combobox', { name: 'من' }), 'zzz')
    expect(screen.getByText('لا نتائج مطابقة')).toBeTruthy()
  })

  it.each([false, true])('closes on Escape, the panel first inside a dialog (dialog: %s)', async (inDialog) => {
    const { user } = renderApp(<One inDialog={inDialog} />)
    await user.click(screen.getByRole('combobox', { name: 'من' }))
    expect(await screen.findAllByRole('option')).toHaveLength(3)

    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryAllByRole('option')).toHaveLength(0))
    expect(screen.queryByRole('dialog') !== null).toBe(inDialog)
  })
})

describe('Select', () => {
  function Pick() {
    const [value, setValue] = useState('a')
    return (
      <>
        <Select
          aria-label="الحالة"
          value={value}
          onChange={setValue}
          options={[
            { value: 'a', label: 'نشط' },
            { value: 'b', label: 'موقوف', hint: 'لا يدخل' },
          ]}
        />
        <output>{value}</output>
      </>
    )
  }

  it('opens a listbox and picks by click or keyboard', async () => {
    const { user } = renderApp(<Pick />)
    const button = screen.getByRole('button', { name: 'الحالة' })
    expect(button.textContent).toContain('نشط')

    await user.click(button)
    expect(screen.getByRole('listbox')).toBeTruthy()
    await user.keyboard('{ArrowDown}{Enter}')
    expect(screen.getByRole('status').textContent).toBe('b')
    expect(button.textContent).toContain('موقوف')
  })
})

describe('MultiCombobox', () => {
  function Many() {
    const [value, setValue] = useState<string[]>(['u1'])
    return (
      <>
        <MultiCombobox aria-label="الفروع" value={value} onChange={setValue} placeholder="اختر" options={people} />
        <output>{value.join(',')}</output>
      </>
    )
  }

  it('shows the chosen as chips, adds by picking, and takes off with × or Backspace', async () => {
    const { user } = renderApp(<Many />)
    expect(screen.getByRole('button', { name: 'إزالة أحمد علي' })).toBeTruthy()

    await user.click(screen.getByRole('combobox', { name: 'الفروع' }))
    await user.click(screen.getAllByRole('option')[1]!)
    expect(screen.getByRole('status').textContent).toBe('u1,u2')

    await user.click(screen.getByRole('button', { name: 'إزالة أحمد علي' }))
    expect(screen.getByRole('status').textContent).toBe('u2')

    await user.click(screen.getByRole('combobox', { name: 'الفروع' }))
    await user.keyboard('{Backspace}')
    expect(screen.getByRole('status').textContent).toBe('')
  })
})
