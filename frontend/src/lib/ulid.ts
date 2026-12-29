const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'

/**
 * A ULID (26 Crockford base-32 letters: 48 bits of milliseconds, then 80 random bits). Forms that record a document
 * make one per mount and send it as `client_ref` with every try, so a retry after a lost answer records nothing twice.
 */
export function ulid(now = Date.now()): string {
  let time = ''
  for (let rest = now, i = 0; i < 10; i++, rest = Math.floor(rest / 32)) time = CROCKFORD[rest % 32]! + time
  // 256 is a multiple of 32: every letter equally likely.
  const random = Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => CROCKFORD[byte % 32]!).join('')
  return time + random
}
