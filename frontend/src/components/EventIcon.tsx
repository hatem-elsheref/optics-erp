import {
  ActivityIcon,
  BoxesIcon,
  BuildingIcon,
  ContactRoundIcon,
  GlassesIcon,
  KeyRoundIcon,
  LogInIcon,
  PackageIcon,
  PaperclipIcon,
  ShieldAlertIcon,
  ShieldIcon,
  StoreIcon,
  UserPlusIcon,
  UserRoundIcon,
  UserXIcon,
  UsersRoundIcon,
  type LucideIcon,
} from 'lucide-react'

import { cn } from '@/lib/utils'

const EXACT: Record<string, LucideIcon> = {
  'auth.login': LogInIcon,
  'auth.login_failed': ShieldAlertIcon,
  'auth.password_changed': KeyRoundIcon,
  'user.created': UserPlusIcon,
  'user.deactivated': UserXIcon,
  'user.password_reset': KeyRoundIcon,
}
const BY_KIND: Record<string, LucideIcon> = {
  user: UserRoundIcon,
  role: ShieldIcon,
  branch: BuildingIcon,
  tenant: StoreIcon,
  customer: ContactRoundIcon,
  family: UsersRoundIcon,
  prescription: GlassesIcon,
  attachment: PaperclipIcon,
  brand: PackageIcon,
  product: PackageIcon,
  variant: PackageIcon,
  variants: PackageIcon,
  barcodes: PackageIcon,
  stock: BoxesIcon,
}

/** Whether an event is worth the warning colour wherever it is listed. */
const isWarning = (event: string) => event === 'auth.login_failed'

/** An audit event's icon, by its exact name or else its kind. */
export function EventIcon({ event, className }: { event: string; className?: string }) {
  const Icon = EXACT[event] ?? BY_KIND[event.split('.')[0] ?? ''] ?? ActivityIcon
  return <Icon aria-hidden className={cn('size-4', className)} strokeWidth={1.9} />
}

/** The icon on a rounded tile, as the activity lists show it. */
export function EventTile({ event, className }: { event: string; className?: string }) {
  return (
    <span
      className={cn(
        'grid size-9 shrink-0 place-items-center rounded-xl',
        isWarning(event) ? 'bg-warning/12 text-warning' : 'bg-muted text-muted-foreground',
        className,
      )}
    >
      <EventIcon event={event} />
    </span>
  )
}
