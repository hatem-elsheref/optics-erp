import type { ReactNode } from 'react'

/** The card's footer strip (the pager), on the card's own surface under a hairline. */
export function TableFooter({ children }: { children: ReactNode }) {
  return <div className="rounded-b-xl border-t px-3 py-2 sm:px-4">{children}</div>
}

/** A thin bar sliding along the card's top edge while the next page is read; the rows stay, dimmed. */
export function StaleBar() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 z-20 h-0.5 overflow-hidden rounded-t-xl">
      <div className="h-full w-1/3 animate-[table-progress_1.1s_ease-in-out_infinite] rounded-full bg-primary rtl:animate-[table-progress-rtl_1.1s_ease-in-out_infinite]" />
    </div>
  )
}
