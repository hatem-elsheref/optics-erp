import { describe, expect, it } from 'vitest'

import { normaliseScan } from './barcode'

describe('normaliseScan', () => {
  it('reads Arabic and Persian digits and gives a UPC-A its leading 0', () => {
    expect(normaliseScan('٠١٢٣٤٥٦٧٨٩٠٥')).toBe('0012345678905')
    expect(normaliseScan('۰۱۲۳۴۵۶۷۸۹۰۵')).toBe('0012345678905')
  })

  it('drops spaces, hyphens and the newline a scanner sends', () => {
    expect(normaliseScan(' 2000-000 000015\n')).toBe('2000000000015')
    expect(normaliseScan('96385074')).toBe('96385074')
  })

  it('refuses anything else, and lengths outside 8 to 14', () => {
    expect(normaliseScan('V-0000001')).toBeNull()
    expect(normaliseScan('راي بان 2000')).toBeNull()
    expect(normaliseScan('1234567')).toBeNull()
    expect(normaliseScan('123456789012345')).toBeNull()
    expect(normaliseScan('')).toBeNull()
  })
})
