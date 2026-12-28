import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { useAuth } from '@/lib/session'

import type { AuditEvent } from './api'
import { subjectPath, subjectText } from './format'

/** What an event is about; a product's name opens its page for whoever may see products. */
export function SubjectName({ event }: { event: AuditEvent }) {
  const { t } = useTranslation()
  const { can } = useAuth()
  const name = <bdi>{subjectText(event, t) ?? '—'}</bdi>
  const path = subjectPath(event)

  return path && can('products.view') ? (
    <Link to={path} className="underline-offset-4 hover:text-primary hover:underline">
      {name}
    </Link>
  ) : (
    name
  )
}
