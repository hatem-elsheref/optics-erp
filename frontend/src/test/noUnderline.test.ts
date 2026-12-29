import { describe, expect, it } from 'vitest'

/** The owner's rule: no underlined links in the app. Show intent with colour, weight and a subtle hover background. */
const UNDERLINE =
  /(^|[\s'"`:])(hover:|focus:|focus-visible:)?(underline|no-underline)(?=$|[\s'"`])|underline-offset-|decoration-/

/** Comments may talk about underlines (the tabs' gliding indicator); code may not ask for one. */
const withoutComments = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/[^\n]*/g, '$1')

/** Every string literal (quotes and template text) in the source. */
const strings = (text: string) => text.match(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`/g) ?? []

describe('underlines', () => {
  const sources = import.meta.glob<string>('/src/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true })

  it('are never asked for in a class', () => {
    const found: string[] = []
    for (const [file, text] of Object.entries(sources)) {
      if (/\.test\.tsx?$/.test(file)) continue
      for (const literal of strings(withoutComments(text))) {
        if (UNDERLINE.test(literal)) found.push(`${file}: ${literal.slice(0, 120)}`)
      }
    }
    expect(found).toEqual([])
  })

  it('catches the usual spellings', () => {
    for (const bad of [
      "'hover:underline'",
      '"underline underline-offset-4"',
      '`decoration-primary/40`',
      "'no-underline'",
    ]) {
      expect(UNDERLINE.test(bad), bad).toBe(true)
    }
    expect(UNDERLINE.test("'line-through text-destructive'")).toBe(false)
    expect(UNDERLINE.test("'the underlined tab'")).toBe(false)
  })
})
