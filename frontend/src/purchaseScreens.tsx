import { lazy } from 'react'

import { withWords } from '@/i18n/features'

// The purchases screens, each with its words (receipt states and payment methods are bundled).
const words = <Module,>(load: Promise<Module>) => withWords(load, 'purchases')

export const ReceiptsPage = lazy(async () => ({
  default: (await words(import('@/features/purchases/ReceiptsPage'))).ReceiptsPage,
}))
export const ReceiptPage = lazy(async () => ({
  default: (await words(import('@/features/purchases/ReceiptPage'))).ReceiptPage,
}))
export const NewReceiptPage = lazy(async () => ({
  default: (await words(import('@/features/purchases/ReceiptFormPage'))).NewReceiptPage,
}))
export const EditReceiptPage = lazy(async () => ({
  default: (await words(import('@/features/purchases/ReceiptFormPage'))).EditReceiptPage,
}))
export const SupplierReturnFormPage = lazy(async () => ({
  default: (await words(import('@/features/purchases/SupplierReturnFormPage'))).SupplierReturnFormPage,
}))
export const ReturnPage = lazy(async () => ({
  default: (await words(import('@/features/purchases/ReturnPage'))).ReturnPage,
}))
