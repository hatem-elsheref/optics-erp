import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'

import i18n from '@/i18n'

/** How long a removed file can be brought back before the server is told. */
export const UNDO_WINDOW = 6000

type Item = { id: string; name: string }

/**
 * Removing with Undo where the server has no restore: the item is hidden at once and an Undo toast is shown; the
 * removal is sent when the window passes, or at once when the panel goes away (leaving the page does not lose it).
 * `send` gets `putBack` to show the item again when the server refuses.
 */
export function useDeferredRemoval(send: (id: string, putBack: () => void) => void) {
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set())
  const timers = useRef(new Map<string, number>())
  const latest = useRef(send)
  useEffect(() => {
    latest.current = send
  })

  useEffect(() => {
    const pending = timers.current
    return () => {
      for (const [id, timer] of pending) {
        window.clearTimeout(timer)
        latest.current(id, () => {})
      }
      pending.clear()
    }
  }, [])

  const show = (id: string) =>
    setHidden((current) => {
      const next = new Set(current)
      next.delete(id)
      return next
    })

  const remove = ({ id, name }: Item) => {
    setHidden((current) => new Set(current).add(id))
    const timer = window.setTimeout(() => {
      timers.current.delete(id)
      latest.current(id, () => show(id))
    }, UNDO_WINDOW)
    timers.current.set(id, timer)
    toast.success(i18n.t('customers.attachments.removed', { name }), {
      duration: UNDO_WINDOW,
      action: {
        label: i18n.t('common.undo'),
        onClick: () => {
          const pending = timers.current.get(id)
          if (pending === undefined) return
          window.clearTimeout(pending)
          timers.current.delete(id)
          show(id)
          toast.success(i18n.t('common.undone'))
        },
      },
    })
  }

  return { hidden, remove, show }
}
