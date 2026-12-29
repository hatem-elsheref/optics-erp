import { errorText } from '@/api/errors'
import { ApiError } from '@/api/http'

/**
 * A refused post or void, split: what names a line (`lines.<i>.variant_id|quantity`: `variant_archived`,
 * `stock_insufficient` with what the line found) by line index, and the rest as one sentence for a toast.
 */
export function lineProblems(error: unknown): { lines: Map<number, string>; rest: string[] } {
  const lines = new Map<number, string>()
  const rest: string[] = []
  if (!(error instanceof ApiError)) return { lines, rest }
  for (const [key, entries] of Object.entries(error.errors)) {
    const match = /^lines\.(\d+)\./.exec(key)
    const sentences = entries.map((entry) => errorText(entry.code, entry.params))
    if (!match) {
      rest.push(...sentences)
      continue
    }
    const index = Number(match[1])
    lines.set(index, [lines.get(index), ...sentences].filter(Boolean).join(' '))
  }
  return { lines, rest }
}
