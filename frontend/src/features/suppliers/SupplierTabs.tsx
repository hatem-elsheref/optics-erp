import {
  BanknoteIcon,
  FileTextIcon,
  LayoutGridIcon,
  PackageOpenIcon,
  TagIcon,
  Undo2Icon,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'

import type { Supplier } from './api'
import { PaymentsTab, ReturnsTab } from './DocumentsTabs'
import { PricesTab } from './PricesTab'
import { PurchasesTab } from './PurchasesTab'
import { StatementTab } from './StatementTab'
import type { SupplierAction } from './SupplierHeader'
import { SupplierOverview } from './SupplierOverview'
import { useSeesCosts } from './format'

const TABS = ['overview', 'statement', 'purchases', 'payments', 'returns', 'prices'] as const
export type Tab = (typeof TABS)[number]

const ICONS: Record<Tab, LucideIcon> = {
  overview: LayoutGridIcon,
  statement: FileTextIcon,
  purchases: PackageOpenIcon,
  payments: BanknoteIcon,
  returns: Undo2Icon,
  prices: TagIcon,
}

type Props = {
  supplier: Supplier
  /** The `?tab=` asked for; an unknown or forbidden one shows the overview. */
  asked: string | null
  onTab: (tab: Tab) => void
  act: (action: SupplierAction, opener: HTMLElement) => void
}

/** The account's tabs; last prices only for readers of costs (the server refuses the others). Tab in the URL. */
export function SupplierTabs({ supplier, asked, onTab, act }: Props) {
  const { t } = useTranslation()
  const costs = useSeesCosts()
  const tabs: readonly Tab[] = costs ? TABS : TABS.filter((tab) => tab !== 'prices')
  const tab: Tab = tabs.find((value) => value === asked) ?? 'overview'
  const list = useRef<HTMLDivElement>(null)

  // On a phone the tabs scroll sideways: keep the open one in sight (a link may open any of them).
  useEffect(() => {
    list.current?.querySelector('[data-state="active"]')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
  }, [tab])

  return (
    <Tabs value={tab} onValueChange={(next) => onTab(next as Tab)} className="flex flex-col gap-5">
      <TabsList ref={list} className="overflow-x-auto overflow-y-hidden [scrollbar-width:none]" data-print="hide">
        {tabs.map((value) => {
          const Icon = ICONS[value]
          return (
            <TabsTrigger key={value} value={value} className="shrink-0">
              <Icon aria-hidden />
              {t(`suppliers.page.tabs.${value}`)}
            </TabsTrigger>
          )
        })}
      </TabsList>
      <TabsContent value="overview">
        <SupplierOverview supplier={supplier} act={act} onStatement={() => onTab('statement')} />
      </TabsContent>
      <TabsContent value="statement">
        <StatementTab supplier={supplier} />
      </TabsContent>
      <TabsContent value="purchases">
        <PurchasesTab supplier={supplier} />
      </TabsContent>
      <TabsContent value="payments">
        <PaymentsTab supplier={supplier} />
      </TabsContent>
      <TabsContent value="returns">
        <ReturnsTab supplier={supplier} />
      </TabsContent>
      {costs && (
        <TabsContent value="prices">
          <PricesTab supplier={supplier} />
        </TabsContent>
      )}
    </Tabs>
  )
}
