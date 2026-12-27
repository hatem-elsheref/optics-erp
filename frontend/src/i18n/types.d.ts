import 'i18next'

import type ar from './ar.json'

/** Makes `t('…')` with a key that does not exist a type error. */
declare module 'i18next' {
  interface CustomTypeOptions {
    resources: { translation: typeof ar }
  }
}
