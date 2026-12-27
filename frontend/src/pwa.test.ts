import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { pwaOptions } from './pwa.config'

describe('installable app', () => {
  it('has a manifest in Arabic, right to left, with every icon size it needs', () => {
    const manifest = pwaOptions.manifest
    if (!manifest) throw new Error('no manifest')
    expect(manifest).toMatchObject({ lang: 'ar', dir: 'rtl', display: 'standalone', start_url: '/' })
    const icons = manifest.icons ?? []
    expect(icons.map((icon) => icon.sizes)).toEqual(expect.arrayContaining(['192x192', '512x512']))
    expect(icons.some((icon) => icon.purpose === 'maskable')).toBe(true)
  })

  it('never caches the API, the CSRF route or server files, and keeps no runtime cache', () => {
    const workbox = pwaOptions.workbox!
    expect(workbox.runtimeCaching ?? []).toEqual([])
    const denied = workbox.navigateFallbackDenylist ?? []
    for (const path of ['/api/users', '/sanctum/csrf-cookie', '/storage/logo.png'])
      expect(denied.some((pattern) => pattern.test(path))).toBe(true)
    expect(workbox.globPatterns?.join()).not.toMatch(/json/)
  })

  it('tells iOS how to install it', () => {
    const html = readFileSync('index.html', 'utf8')
    expect(html).toContain('rel="apple-touch-icon"')
    expect(html).toContain('apple-mobile-web-app-capable')
    expect(html).toContain('name="theme-color"')
  })
})
