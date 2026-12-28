/** Arabic and Persian digits made ASCII; everything else as typed. */
export const latinDigits = (text: string) =>
  text
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))

/**
 * The one form a scanned or typed code is looked up in, as the backend's `Ean13::normalise`: spaces and hyphens
 * dropped, Arabic and Persian digits made ASCII, a UPC-A (12 digits) given its leading 0; null unless 8–14 digits.
 */
export function normaliseScan(raw: string): string | null {
  const code = latinDigits(raw).replace(/[\s-]+/g, '')
  if (!/^\d+$/.test(code)) return null
  if (code.length === 12) return `0${code}`
  return code.length >= 8 && code.length <= 14 ? code : null
}
