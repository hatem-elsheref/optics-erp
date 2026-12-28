import type { ReactNode } from 'react'

import { look } from './tableLook'

/** The pager: a strip on the card under a hairline (classic), or a bar of its own under the rows (floating). */
export function TableFooter({ children }: { children: ReactNode }) {
  return <div className={look.footer}>{children}</div>
}

/** A thin bar sliding along the card's top edge while the next page is read; the rows stay, dimmed. */
export function StaleBar() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 z-20 h-0.5 overflow-hidden rounded-t-xl">
      <div className="h-full w-1/3 animate-[table-progress_1.1s_ease-in-out_infinite] rounded-full bg-primary rtl:animate-[table-progress-rtl_1.1s_ease-in-out_infinite]" />
    </div>
  )
}
