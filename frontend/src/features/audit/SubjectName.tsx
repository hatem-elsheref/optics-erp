import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { useAuth } from '@/lib/session'

import type { AuditEvent } from './api'
import { subjectPath, subjectText } from './format'

/** What an event is about; its name opens its page (a product, a supplier, a document) for whoever may see it. */
export function SubjectName({ event }: { event: AuditEvent }) {
  const { t } = useTranslation()
  const { can } = useAuth()
  const name = <bdi>{subjectText(event, t) ?? '—'}</bdi>
  const path = subjectPath(event, can)

  return path ? (
    <Link to={path} className="rounded-sm transition-colors hover:text-primary">
      {name}
    </Link>
  ) : (
    name
  )
}
