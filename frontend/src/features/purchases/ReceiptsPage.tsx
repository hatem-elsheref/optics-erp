import { PlusIcon, Undo2Icon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'

import { screens } from '@/components/layout/screens'
import { Button } from '@/components/ui/button'
import { PageHeader } from '@/components/ui/page-header'
import { Segmented } from '@/components/ui/segmented'
import { useAuth } from '@/lib/session'

import { ReceiptsList } from './ReceiptsList'
import { ReturnsList } from './ReturnsList'

type View = 'receipts' | 'returns'

/** "المشتريات": goods receipts and supplier returns. The route asks for `purchases.manage` or `suppliers.view`. */
export function ReceiptsPage() {
  const { t } = useTranslation()
  const { can, activeBranch } = useAuth()
  const [params, setParams] = useSearchParams()
  const view: View = params.get('view') === 'returns' ? 'returns' : 'receipts'
  // The forms need both rights (their routes ask for both).
  const manage = can('purchases.manage') && can('suppliers.view')

  const newReceipt = manage && (
    <Button asChild>
      <Link to={`${screens.purchases.path}/new`} data-new-item aria-keyshortcuts="n">
        <PlusIcon aria-hidden />
        {t('purchases.add')}
      </Link>
    </Button>
  )
  const newReturn = manage && (
    <Button asChild variant={view === 'returns' ? 'default' : 'outline'}>
      <Link to={`${screens.purchases.path}/returns/new`}>
        <Undo2Icon aria-hidden />
        {t('purchases.addReturn')}
      </Link>
    </Button>
  )

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title={t('nav.purchases')}
        description={t('purchases.description', { branch: activeBranch?.name ?? '' })}
        actions={
          <>
            {view === 'receipts' ? newReturn : null}
            {view === 'receipts' ? newReceipt : newReturn}
          </>
        }
      />
      <Segmented<View>
        label={t('nav.purchases')}
        value={view}
        // Each view keeps its own filters: switching starts the other one clean.
        onChange={(next) => setParams(next === 'returns' ? { view: next } : {}, { replace: true })}
        options={[
          { value: 'receipts', label: t('purchases.tabs.receipts') },
          { value: 'returns', label: t('purchases.tabs.returns') },
        ]}
        className="self-start"
      />
      {view === 'receipts' ? <ReceiptsList add={newReceipt} /> : <ReturnsList add={newReturn} />}
    </div>
  )
}
