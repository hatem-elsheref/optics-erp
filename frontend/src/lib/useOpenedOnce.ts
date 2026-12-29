import { useState } from 'react'

/** True from the first time `open` is: a lazy dialog is drawn from then on, so it can still animate closed. */
export function useOpenedOnce(open: boolean) {
  const [opened, setOpened] = useState(open)
  if (open && !opened) setOpened(true)
  return opened
}
