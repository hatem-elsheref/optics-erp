import { lazy } from 'react'

import { withWords } from '@/i18n/features'

// The transfer screens, each with its words (route-loaded, never in the first load).
const words = <Module,>(load: Promise<Module>) => withWords(load, 'transfers')

export const TransfersPage = lazy(async () => ({
  default: (await words(import('@/features/stock/TransfersPage'))).TransfersPage,
}))
export const TransferFormPage = lazy(async () => ({
  default: (await words(import('@/features/stock/TransferFormPage'))).TransferFormPage,
}))
export const TransferPage = lazy(async () => ({
  default: (await words(import('@/features/stock/TransferPage'))).TransferPage,
}))
