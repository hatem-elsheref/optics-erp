import { useMutation } from '@tanstack/react-query'
import { screen, waitFor } from '@testing-library/react'
import { expect, it } from 'vitest'

import { renderApp } from '@/test/render'

import { TopProgress } from './TopProgress'

function Save() {
  const save = useMutation({ mutationFn: () => new Promise((done) => setTimeout(done, 400)) })
  return (
    <button type="button" onClick={() => save.mutate()}>
      save
    </button>
  )
}

it('runs a thin line at the top while a save lasts, and takes it away after', async () => {
  const { user } = renderApp(
    <>
      <TopProgress />
      <Save />
    </>,
  )
  expect(screen.queryByTestId('top-progress')).toBeNull()

  await user.click(screen.getByRole('button', { name: 'save' }))
  expect(await screen.findByTestId('top-progress')).toBeTruthy()
  await waitFor(() => expect(screen.queryByTestId('top-progress')).toBeNull())
})
