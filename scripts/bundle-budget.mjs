#!/usr/bin/env node
// First-load JS of the login and home pages, from a build made with `vite build --manifest`: the static import closure
// of the entry plus the screens those pages ask for at once (raw and gzip, kB = 1000 bytes). Fails over the budget.
// Usage: node scripts/bundle-budget.mjs [frontend/dist]
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { gzipSync } from 'node:zlib'

const dist = resolve(process.argv[2] ?? 'frontend/dist')
const manifest = JSON.parse(readFileSync(join(dist, '.vite', 'manifest.json'), 'utf8'))

// What each page downloads before it can paint: the entry, then its screen (and, for home, the shell and the default
// layout, "brief"). Keys are the manifest's (source paths). Raise a budget only with a written reason (quality gate).
const pages = {
  login: { budget: 850, roots: ['index.html', 'src/features/auth/LoginPage.tsx'] },
  home: {
    budget: 1000,
    roots: [
      'index.html',
      'src/components/layout/AppShell.tsx',
      'src/features/home/HomePage.tsx',
      'src/features/home/layouts/Brief/BriefLayout.tsx',
    ],
  },
}

/** Every JS file a set of chunks loads statically. */
function closure(roots) {
  const files = new Set()
  const visit = (key) => {
    const chunk = manifest[key]
    if (!chunk) throw new Error(`Not in the build manifest: ${key} (renamed? update scripts/bundle-budget.mjs)`)
    if (files.has(chunk.file)) return
    files.add(chunk.file)
    for (const next of chunk.imports ?? []) visit(next)
  }
  roots.forEach(visit)
  return [...files].filter((file) => file.endsWith('.js'))
}

let failed = false
for (const [name, { budget, roots }] of Object.entries(pages)) {
  const files = closure(roots)
  let raw = 0
  let gzip = 0
  for (const file of files) {
    const bytes = readFileSync(join(dist, file))
    raw += bytes.length
    gzip += gzipSync(bytes, { level: 9 }).length
  }
  const kb = (n) => (n / 1000).toFixed(0)
  const over = raw / 1000 > budget
  failed ||= over
  console.log(
    `${over ? 'FAIL' : 'ok  '} ${name.padEnd(5)} ${kb(raw)} kB raw / ${kb(gzip)} kB gzip (${files.length} files; budget ${budget} kB raw)`,
  )
}
process.exit(failed ? 1 : 0)
