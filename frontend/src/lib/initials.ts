/** A person's initials and colour, for `Avatar`. */
/** One colour per name, the same everywhere the person appears. Full class names, so Tailwind keeps them. */
const COLOURS = [
  'bg-avatar-1/15 text-avatar-1',
  'bg-avatar-2/15 text-avatar-2',
  'bg-avatar-3/15 text-avatar-3',
  'bg-avatar-4/15 text-avatar-4',
  'bg-avatar-5/15 text-avatar-5',
  'bg-avatar-6/15 text-avatar-6',
]

export function colourOf(name: string): string {
  let hash = 0
  for (const char of name.trim()) hash = (hash * 31 + char.codePointAt(0)!) >>> 0
  return COLOURS[hash % COLOURS.length]!
}

/**
 * Initials: two letters for a Latin name ("Demo Owner" → "DO"), one for Arabic, whose letters would join into a
 * word.
 */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  const first = Array.from(words[0] ?? '?')[0] ?? '?'
  const latin = /^[A-Za-z]/.test(first)
  const second = latin && words.length > 1 ? (Array.from(words.at(-1)!)[0] ?? '') : ''
  return (first + second).toUpperCase()
}
