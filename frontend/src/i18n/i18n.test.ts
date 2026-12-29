import { describe, expect, it } from 'vitest'

import { errorText } from '@/api/errors'

import i18n from '.'
import ar from './ar.json'
import en from './en.json'
import purchasesAr from './features/purchases.ar.json'
import purchasesEn from './features/purchases.en.json'
import suppliersAr from './features/suppliers.ar.json'
import suppliersEn from './features/suppliers.en.json'
import transfersAr from './features/transfers.ar.json'
import transfersEn from './features/transfers.en.json'

const keys = (node: object, prefix = ''): string[] =>
  Object.entries(node).flatMap(([key, value]) =>
    typeof value === 'string' ? [prefix + key] : keys(value as object, `${prefix}${key}.`),
  )

/** backend/CLAUDE.md, then the Laravel rules the Phase 0 requests use, then the two the SPA adds itself. */
const CODES = [
  ...['tenant_suspended', 'branch_required', 'branch_unknown', 'branch_forbidden', 'account_inactive'],
  ...['limit_branches', 'limit_users', 'code_locked', 'role_system', 'role_in_use', 'beyond_own', 'branches_required'],
  ...['last_owner', 'self_deactivate', 'self_password', 'phone_invalid', 'login_required', 'username_phone_like'],
  ...['invalid_credentials', 'too_many_attempts', 'unauthenticated', 'forbidden', 'not_found', 'method_not_allowed'],
  ...['csrf_mismatch', 'too_many_requests', 'invalid'],
  ...['required', 'present', 'string', 'integer', 'array', 'distinct', 'in', 'ulid', 'max', 'min', 'unique', 'exists'],
  ...['confirmed', 'current_password', 'date_format', 'after', 'alpha_dash'],
  ...['password_like_login', 'different', 'not_pending', 'password_change_required'],
  ...['contact_required', 'holder_change_required', 'holder_needs_phone', 'member_needs_mobile', 'already_in_family'],
  ...['already_member', 'not_member', 'holder_archived', 'customer_archived', 'try_again', 'before_or_equal'],
  ...['too_many_attachments', 'attachment_unavailable', 'file_unreadable', 'heic_unsupported', 'dimensions'],
  ...['mimetypes', 'file', 'uploaded'],
  ...['numeric', 'between', 'multiple_of', 'not_zero', 'prohibited', 'prohibited_if', 'prohibited_if_accepted'],
  ...['required_if', 'required_with', 'after_or_equal', 'boolean', 'date', 'lines_required', 'contact_line_required'],
  ...['spectacle_line_required', 'line_kind_mismatch', 'add_not_allowed', 'pd_conflict', 'pd_incomplete'],
  ...['examiner_not_eligible', 'already_corrected', 'different_customers', 'branch_not_shop'],
  // Catalog and stock.
  ...['stock_insufficient', 'variant_duplicate', 'barcode_taken', 'grid_too_large', 'product_ordered_no_stock'],
  ...[
    'product_archived',
    'variant_archived',
    'cost_required',
    'date_in_future',
    'required_without',
    'prohibits',
    'list',
    'decimal',
    'regex',
    'not_in',
  ],
  // Suppliers.
  ...['opening_already_set', 'not_draft', 'already_void', 'supplier_archived', 'return_before_receipt'],
  ...['cheque_fields_required', 'receipt_has_returns', 'return_exceeds_receipt', 'allocation_exceeds'],
  ...['cost_exceeds_stock_value', 'brand_kind_mismatch'],
  // Transfers.
  ...['same_branch', 'branch_inactive', 'not_in_transit'],
  ...['unknown', 'network'],
]

/** Each feature's words (loaded with its screens), Arabic and English. */
const FEATURES = {
  suppliers: [suppliersAr, suppliersEn],
  purchases: [purchasesAr, purchasesEn],
  transfers: [transfersAr, transfersEn],
} as const

describe('translations', () => {
  it('has the same keys in Arabic and English', () => {
    expect(keys(en).sort()).toEqual(keys(ar).sort())
  })

  it.each(Object.entries(FEATURES))(
    'has the same %s keys in Arabic and English, none in the first load',
    (name, pair) => {
      const [arabic, english] = pair
      expect(keys(english).sort()).toEqual(keys(arabic).sort())
      expect(Object.hasOwn(ar, name)).toBe(false)
      expect(Object.hasOwn(en, name)).toBe(false)
    },
  )

  it('says picks over the payment in its own words, apart from a receipt overpaid', () => {
    expect(suppliersAr.payment.picksOverAmount).toBe('مجموع التوزيع أكبر من مبلغ الدفعة.')
    expect(suppliersEn.payment.picksOverAmount).toBe('The picks add up to more than the payment.')
    expect(suppliersAr.payment.picksOverAmount).not.toBe(ar.errors.allocation_exceeds)
  })

  it('says the most a unit may cost as money, kept whole in Arabic', () => {
    expect(errorText('cost_exceeds_stock_value', { max: '1234.5000' })).toBe(
      ar.errors.cost_exceeds_stock_value.replace('{{max}}', '\u20661,234.50\u2069'),
    )
  })

  it('has a sentence for every error code', () => {
    expect(Object.keys(ar.errors).sort()).toEqual([...CODES].sort())
  })

  it('keeps <html> in step with the language, Arabic first', async () => {
    expect(i18n.language).toBe('ar')
    expect(document.documentElement).toMatchObject({ lang: 'ar', dir: 'rtl' })
    expect(document.title).toBe(ar.app.name)

    await i18n.changeLanguage('en')

    expect(document.documentElement).toMatchObject({ lang: 'en', dir: 'ltr' })
    expect(document.title).toBe(en.app.name)
    expect(i18n.t('errors.network')).toBe(en.errors.network)
    expect(localStorage.getItem('optics.lang')).toBe('en')
  })
})
