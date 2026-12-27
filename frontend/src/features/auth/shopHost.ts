/**
 * The shop this sign-in page belongs to, as its address: every shop has its own subdomain, and nothing about the
 * shop is public before signing in. Null on a bare host (localhost, an IP, a two-part domain). In development the
 * page runs on localhost and the shop is the one the dev server proxies to.
 */
export function shopHost(host: string, devOrigin?: string): string | null {
  let name = host.split(':')[0] ?? ''
  if (devOrigin && (name === 'localhost' || name === '127.0.0.1')) {
    try {
      name = new URL(devOrigin).hostname
    } catch {
      return null
    }
  }
  if (/^[\d.]+$/.test(name) || name.includes('[')) return null
  return name.split('.').length >= 3 ? name : null
}
