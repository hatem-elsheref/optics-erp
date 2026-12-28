import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { useAuth } from '@/lib/session'

import type { Dashboard } from '../api'
import { factsOf } from './facts'
import type { Context } from './sentences'

/** What the sentence builders need: the language, its words, and what this person may open. */
export function useSayContext(): Context {
  const { t, i18n } = useTranslation()
  const { can } = useAuth()
  return { t, language: i18n.language, can }
}

/** The facts of a dashboard, and the context to word them. */
export function useFacts(data: Dashboard) {
  const context = useSayContext()
  const facts = useMemo(() => factsOf(data), [data])
  return { facts, context }
}
