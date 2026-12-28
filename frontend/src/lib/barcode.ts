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

/** 13 digits whose last is the right EAN-13 check digit (backend `Ean13`). */
export function isEan13(code: string): boolean {
  if (!/^\d{13}$/.test(code)) return false
  const sum = [...code.slice(0, 12)].reduce((total, digit, i) => total + Number(digit) * (i % 2 === 0 ? 1 : 3), 0)
  return (10 - (sum % 10)) % 10 === Number(code[12])
}
