/**
 * The Arabic words as a screen sees them once its feature's words have come: the first-load file plus every feature
 * file. Tests of feature screens read their expected text from here.
 */
import base from '@/i18n/ar.json'
import purchases from '@/i18n/features/purchases.ar.json'
import suppliers from '@/i18n/features/suppliers.ar.json'
import transfers from '@/i18n/features/transfers.ar.json'

export const ar = { ...base, suppliers, purchases, transfers }
