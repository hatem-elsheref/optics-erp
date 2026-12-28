import { describe, expect, it } from 'vitest'

import { ApiError } from '@/api/http'

import { onFormPaths } from './payload'

describe('onFormPaths', () => {
  it('moves line errors onto the grid and keeps the rest of the refusal', () => {
    const error = new ApiError(422, 'The given data was invalid.', {
      'lines.1.bc': [{ code: 'between', params: {} }],
      'purpose.0': [{ code: 'in', params: {} }],
    })
    const moved = onFormPaths(error, ['spectacle.od', 'contact.od']) as ApiError
    expect(moved).toBeInstanceOf(ApiError)
    expect(moved.message).toBe('The given data was invalid.')
    expect(moved.status).toBe(422)
    expect(Object.keys(moved.errors)).toEqual(['contact.od.bc', 'purpose'])
  })
})
