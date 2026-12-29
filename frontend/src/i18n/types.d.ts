import 'i18next'

import type ar from './ar.json'
import type purchases from './features/purchases.ar.json'
import type suppliers from './features/suppliers.ar.json'
import type transfers from './features/transfers.ar.json'

/**
 * Makes `t('…')` with a key that does not exist a type error. Feature words (`./features`) are merged into the same
 * bundle under their top key when their screen loads.
 */
declare module 'i18next' {
  interface CustomTypeOptions {
    resources: {
      translation: typeof ar & { suppliers: typeof suppliers; purchases: typeof purchases; transfers: typeof transfers }
    }
  }
}
