import { ContactRoundIcon, UserPlusIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { CommandGroup, CommandItem } from '@/components/ui/command'
import { CUSTOMER_SEARCH_MIN, useCustomerSearch } from '@/lib/customers'
import { useAuth } from '@/lib/session'

/** How long typing pauses before the server is asked (the list's search waits as long). */
const DELAY = 300

type Props = { search: string; run: (action: () => void) => void }

/**
 * The palette's customers: what the server finds for the typed text (Arabic folding, phone forms and codes are its
 * job, so every answer is shown as it is), and "new customer".
 */
export function PaletteCustomers({ search, run }: Props) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { can } = useAuth()
  const [asked, setAsked] = useState('')
  const typed = search.trim()

  useEffect(() => {
    const timer = setTimeout(() => setAsked(typed), DELAY)
    return () => clearTimeout(timer)
  }, [typed])

  const query = useCustomerSearch(asked, can('customers.view'))
  // Only the answer for exactly what is typed now: nothing while typing, below 2 characters or for older text.
  const current = asked === typed && typed.length >= CUSTOMER_SEARCH_MIN && !query.isPlaceholderData
  const shown = current ? (query.data?.data ?? []) : []

  if (shown.length === 0 && !can('customers.manage')) return null
  return (
    <CommandGroup heading={t('command.customers')}>
      {shown.map((customer) => (
        <CommandItem
          key={customer.id}
          value={`customer ${customer.id} ${customer.name}`}
          // The server matched it: the typed text is a keyword, so the palette's own filter keeps it.
          keywords={[typed, customer.name, customer.code]}
          onSelect={() => run(() => void navigate(`/customers/${customer.id}`))}
        >
          <ContactRoundIcon aria-hidden />
          <span className="flex-1 truncate">{customer.name}</span>
          <span dir="ltr" className="text-xs text-muted-foreground tabular-nums">
            {customer.code}
          </span>
        </CommandItem>
      ))}
      {can('customers.manage') && (
        <CommandItem
          value={`customer new ${t('command.newCustomer')}`}
          onSelect={() => run(() => void navigate('/customers', { state: { add: true } }))}
        >
          <UserPlusIcon aria-hidden />
          {t('command.newCustomer')}
        </CommandItem>
      )}
    </CommandGroup>
  )
}
