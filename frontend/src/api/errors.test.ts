import { renderHook } from '@testing-library/react'
import { useForm } from 'react-hook-form'
import { describe, expect, it } from 'vitest'

import i18n from '@/i18n'

import { applyServerErrors, errorMessage, errorText } from './errors'
import { ApiError } from './http'

type Values = { name: string; phone: string | undefined; branch_ids: string[]; lines: { code: string }[] }

function form() {
  const { result } = renderHook(() => {
    const methods = useForm<Values>({
      defaultValues: { name: '', phone: undefined, branch_ids: ['a', 'b'], lines: [{ code: '' }] },
    })
    // Read once so react-hook-form keeps `errors` up to date.
    void methods.formState.errors
    return methods
  })
  return result.current
}

const invalid = (errors: ApiError['errors']) => new ApiError(422, 'The given data was invalid.', errors)

describe('applyServerErrors', () => {
  it('shows a stock-value cap rounded down, so the figure shown is one the server takes', () => {
    expect(errorText('cost_exceeds_stock_value', { max: '16.6666' })).toContain('\u206616.66\u2069')
  })

  it('applies server errors to matching fields and returns the rest', () => {
    const methods = form()

    const rest = applyServerErrors(
      methods,
      invalid({
        name: [{ code: 'max', params: { max: 255 } }],
        branch: [{ code: 'limit_branches', params: { max: 3 } }],
      }),
    )

    expect(methods.getFieldState('name').error).toMatchObject({
      type: 'server',
      message: i18n.t('errors.max', { max: 255 }),
    })
    expect(rest).toBe(i18n.t('errors.limit_branches', { max: 3 }))
    expect(rest).toContain('3')
  })

  it('returns null when every error has a field, empty values included', () => {
    const methods = form()

    const rest = applyServerErrors(
      methods,
      invalid({
        phone: [{ code: 'phone_invalid', params: {} }],
        'lines.0.code': [{ code: 'required', params: {} }],
      }),
    )

    expect(rest).toBeNull()
    expect(methods.getFieldState('phone').error?.message).toBe(i18n.t('errors.phone_invalid'))
    expect(methods.getFieldState('lines.0.code').error?.message).toBe(i18n.t('errors.required'))
  })

  it('puts an error on one item of a list of values on the list', () => {
    const methods = form()

    const rest = applyServerErrors(methods, invalid({ 'branch_ids.1': [{ code: 'exists', params: {} }] }))

    expect(rest).toBeNull()
    expect(methods.getFieldState('branch_ids').error?.message).toBe(i18n.t('errors.exists'))
  })

  it('falls back to a general word for an unknown code', () => {
    expect(applyServerErrors(form(), invalid({ other: [{ code: 'brand_new', params: {} }] }))).toBe(
      i18n.t('errors.invalid'),
    )
  })

  it('returns a general message for anything that carries no codes', () => {
    expect(applyServerErrors(form(), new ApiError(500, 'Server Error', {}))).toBe(i18n.t('errors.unknown'))
    expect(applyServerErrors(form(), new TypeError('a bug'))).toBe(i18n.t('errors.unknown'))
    const offline = new ApiError(0, 'Failed to fetch', { request: [{ code: 'network', params: {} }] })
    expect(applyServerErrors(form(), offline)).toBe(i18n.t('errors.network'))
  })
})

describe('errorMessage', () => {
  it('translates into the current language', async () => {
    const error = invalid({ user: [{ code: 'last_owner', params: {} }] })
    const arabic = errorMessage(error)

    await i18n.changeLanguage('en')

    expect(errorMessage(error)).not.toBe(arabic)
    expect(errorMessage(error)).toBe(i18n.t('errors.last_owner'))
  })
})

describe('money in error sentences', () => {
  const allocation = (left: unknown) => invalid({ amount: [{ code: 'allocation_exceeds', params: { left } }] })

  it("writes the server's amount like every figure, kept whole inside Arabic", () => {
    expect(errorMessage(allocation('1250.5'))).toBe(
      i18n.t('errors.allocation_exceeds', { left: '\u20661,250.50\u2069' }),
    )
  })

  it('gives the client the same sentence for the same code and amount', () => {
    expect(errorText('allocation_exceeds', { left: '1250.5' })).toBe(errorMessage(allocation('1250.5')))
    expect(errorText('allocation_exceeds', { left: '90' })).toContain('\u206690.00\u2069')
  })

  it('leaves other codes and params as sent', () => {
    expect(errorText('max', { max: 255 })).toBe(i18n.t('errors.max', { max: 255 }))
  })
})
