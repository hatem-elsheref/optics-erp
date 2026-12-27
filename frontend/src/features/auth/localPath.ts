/** Only a path of this app: `//host` and `/\\host` leave it. */
export const localPath = (from: string | undefined) => (from && /^\/(?![/\\])/.test(from) ? from : '/')

/** Where an account with a temporary password is held until it chooses its own. */
export const CHANGE_PASSWORD_PATH = '/change-password'
