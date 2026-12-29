import ar from '@/i18n/ar.json'

/** A money column's heading as the screen shows it ("السعر (ج.م)"): see `moneyHeader`. */
export const moneyHead = (label: string): string => ar.common.inMoney.replace('{{label}}', label)
