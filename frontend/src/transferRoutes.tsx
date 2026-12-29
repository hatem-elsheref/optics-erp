import { Route } from 'react-router'

import { screens } from '@/components/layout/screens'
import { RequirePermission } from '@/components/RequirePermission'

import { TransferFormPage, TransferPage, TransfersPage } from './transferScreens'

const path = screens.transfers.path

/** `/stock/transfers…`: reading with `products.view` or `stock.transfer`, sending with `stock.transfer`. */
export const transferRoutes = (
  <Route element={<RequirePermission permission={screens.transfers.permission} />}>
    <Route path={path} element={<TransfersPage />} />
    <Route element={<RequirePermission permission="stock.transfer" />}>
      <Route path={`${path}/new`} element={<TransferFormPage />} />
    </Route>
    <Route path={`${path}/:id`} element={<TransferPage />} />
  </Route>
)
