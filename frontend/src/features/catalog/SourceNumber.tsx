import { Link } from 'react-router'

import { documentPath } from '@/lib/documentPaths'

import type { Movement } from './api'

const numberClass = 'block font-mono text-xs whitespace-nowrap'

/** The document's number, linked to its page where it has one. */
export function SourceNumber({ source }: { source: Movement['source'] }) {
  const path = documentPath(source.type, source.id)
  return path ? (
    <Link to={path} dir="ltr" className={`${numberClass} transition-colors hover:text-primary`}>
      {source.number}
    </Link>
  ) : (
    <span dir="ltr" className={numberClass}>
      {source.number}
    </span>
  )
}
