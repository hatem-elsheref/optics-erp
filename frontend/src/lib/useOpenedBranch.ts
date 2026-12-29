import { useState } from 'react'

import { useActiveBranch } from './useActiveBranch'

/**
 * The branch a form was opened in, frozen for its whole life (lessons: never half live, half frozen): the write's
 * `X-Branch-Id`, its lookups, its keys and the branch it names. `restart()` takes the live one; the form remounts by
 * keying on `opened`. Null only until a branch is known.
 */
export function useOpenedBranch() {
  const live = useActiveBranch()
  const [opened, setOpened] = useState(live)
  if (opened === null && live !== null) setOpened(live)
  return { opened, live, restart: () => setOpened(live) }
}
