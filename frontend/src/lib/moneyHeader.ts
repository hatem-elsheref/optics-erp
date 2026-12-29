import type { TFunction } from 'i18next'

/**
 * The heading of a column of amounts, with the currency once ("السعر (ج.م)", "Price (EGP)"), so the cells stay plain
 * numbers. Every money column header goes through here.
 */
export const moneyHeader = (t: TFunction, label: string): string => t('common.inMoney', { label })
