import { render, screen } from '@testing-library/react'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import ar from '@/i18n/ar.json'

import { Deferred } from './Deferred'
import { ScreenBoundary } from './layout/ScreenBoundary'
import { MemoryRouter } from 'react-router'

function Broken({ error }: { error: Error }): never {
  throw error
}

const draw = (error: Error, onFail?: () => void) =>
  render(
    <MemoryRouter>
      <ScreenBoundary>
        <Deferred onFail={onFail}>
          <Broken error={error} />
        </Deferred>
      </ScreenBoundary>
    </MemoryRouter>,
  )

const unfetched = new TypeError('Failed to fetch dynamically imported module: /assets/x.js')

describe('Deferred', () => {
  beforeEach(() => {
    vi.spyOn(toast, 'error')
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })
  afterEach(() => vi.restoreAllMocks())

  it('leaves out a piece whose file cannot be fetched, and says so', () => {
    draw(unfetched)

    expect(toast.error).toHaveBeenCalledWith(ar.errors.network)
    expect(screen.queryByText(ar.errorPages.failed.title)).toBeNull()
  })

  it('hands any other error to the screen’s own boundary', () => {
    draw(new Error('a bug'))

    expect(screen.getByText(ar.errorPages.failed.title)).toBeTruthy()
    expect(toast.error).not.toHaveBeenCalled()
  })

  it('calls onFail instead, when given one', () => {
    const onFail = vi.fn()
    draw(unfetched, onFail)

    expect(onFail).toHaveBeenCalled()
    expect(toast.error).not.toHaveBeenCalled()
  })
})
