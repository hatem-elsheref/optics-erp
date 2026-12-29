import { Route } from 'react-router'

import { screens } from '@/components/layout/screens'
import { RequirePermission } from '@/components/RequirePermission'

import {
  ReceiptsPage,
  ReceiptPage,
  NewReceiptPage,
  EditReceiptPage,
  SupplierReturnFormPage,
  ReturnPage,
} from './purchaseScreens'

const path = screens.purchases.path

/** `/purchases…`: reading with `purchases.manage` or `suppliers.view`, writing with `purchases.manage`. */
export const purchaseRoutes = (
  <Route element={<RequirePermission permission={screens.purchases.permission} />}>
    <Route path={path} element={<ReceiptsPage />} />
    <Route element={<RequirePermission permission="purchases.manage" />}>
      <Route path={`${path}/new`} element={<NewReceiptPage />} />
      <Route path={`${path}/:id/edit`} element={<EditReceiptPage />} />
      <Route path={`${path}/returns/new`} element={<SupplierReturnFormPage />} />
    </Route>
    <Route path={`${path}/returns/:id`} element={<ReturnPage />} />
    <Route path={`${path}/:id`} element={<ReceiptPage />} />
  </Route>
)
