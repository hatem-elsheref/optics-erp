import type { AuditEvent } from '@/lib/audit'

/** Back-to-back events that say the same thing (event, subject, actor, branch), told once with how many. */
export type Run = { event: AuditEvent; count: number }

export function runsOf(events: AuditEvent[]): Run[] {
  const same = (a: AuditEvent, b: AuditEvent) =>
    a.event === b.event &&
    a.subject_label === b.subject_label &&
    a.actor_name === b.actor_name &&
    a.branch_id === b.branch_id
  const runs: Run[] = []
  for (const event of events) {
    const last = runs.at(-1)
    if (last && same(last.event, event)) last.count += 1
    else runs.push({ event, count: 1 })
  }
  return runs
}
