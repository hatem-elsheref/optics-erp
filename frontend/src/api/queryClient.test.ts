import { MutationObserver } from '@tanstack/react-query'
import { toast } from 'sonner'
import { afterEach, describe, expect, it, vi } from 'vitest'

import i18n from '@/i18n'

import { ApiError } from './http'
import { createQueryClient } from './queryClient'

const run = (fail: unknown, meta?: { done?: 'common.saved'; handlesError?: boolean }) =>
  new MutationObserver(createQueryClient(), {
    mutationFn: () => (fail ? Promise.reject(fail) : Promise.resolve('ok')),
    meta,
  })
    .mutate()
    .catch(() => {})

const refusal = (status: number) => new ApiError(status, 'x', { user: [{ code: 'last_owner', params: {} }] })

describe('createQueryClient', () => {
  afterEach(() => void vi.restoreAllMocks())

  it('says what was saved when the mutation carries a word for it', async () => {
    const success = vi.spyOn(toast, 'success')

    await run(null)
    expect(success).not.toHaveBeenCalled()
    await run(null, { done: 'common.saved' })

    expect(success).toHaveBeenCalledExactlyOnceWith(i18n.t('common.saved'))
  })

  it('says why a change failed, unless the screen or the session handles it', async () => {
    const error = vi.spyOn(toast, 'error')

    await run(refusal(422), { handlesError: true })
    await run(refusal(401))
    await run(refusal(402))
    expect(error).toHaveBeenCalledExactlyOnceWith(i18n.t('errors.tenant_suspended'))
    await run(refusal(422))

    expect(error).toHaveBeenLastCalledWith(i18n.t('errors.last_owner'))
  })

  it('holds requests while offline and does not repeat a refused read', () => {
    const { queries, mutations } = createQueryClient().getDefaultOptions()
    const retry = queries!.retry as (count: number, error: unknown) => boolean

    expect(queries!.networkMode).toBe('online')
    expect(mutations!.networkMode).toBe('online')
    expect(retry(0, refusal(422))).toBe(false)
    expect(retry(0, refusal(500))).toBe(true)
    expect(retry(0, new ApiError(0, 'offline'))).toBe(true)
    expect(retry(2, refusal(500))).toBe(false)
  })
})
