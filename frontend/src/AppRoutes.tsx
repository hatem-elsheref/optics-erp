import { lazy, Suspense } from 'react'
import { Route, Routes } from 'react-router'

import { NotFoundPage } from '@/components/ErrorPages'
import { Loader } from '@/components/Loader'
import { AppShell } from '@/components/layout/AppShell'
import { screens } from '@/components/layout/screens'
import { RequirePermission } from '@/components/RequirePermission'
import { ChangePasswordPage } from '@/features/auth/ChangePasswordPage'
import { ForgotPasswordPage } from '@/features/auth/ForgotPasswordPage'
import { CHANGE_PASSWORD_PATH } from '@/features/auth/localPath'
import { LoginPage } from '@/features/auth/LoginPage'
import { RequireAuth } from '@/features/auth/RequireAuth'
import { HomePage } from '@/features/home/HomePage'

// Admin screens load on first visit. `AppShell` holds the Suspense.
const BranchesPage = lazy(async () => ({ default: (await import('@/features/branches/BranchesPage')).BranchesPage }))
const CustomersPage = lazy(async () => ({
  default: (await import('@/features/customers/CustomersPage')).CustomersPage,
}))
const ProductsPage = lazy(async () => ({
  default: (await import('@/features/catalog/ProductsPage')).ProductsPage,
}))
const NewProductPage = lazy(async () => ({
  default: (await import('@/features/catalog/ProductFormPage')).NewProductPage,
}))
const EditProductPage = lazy(async () => ({
  default: (await import('@/features/catalog/ProductFormPage')).EditProductPage,
}))
const ProductPage = lazy(async () => ({ default: (await import('@/features/catalog/ProductPage')).ProductPage }))
const StockPage = lazy(async () => ({ default: (await import('@/features/stock/StockPage')).StockPage }))
// Its own chunk, with the barcode library.
const LabelsPage = lazy(async () => ({ default: (await import('@/features/stock/LabelsPage')).LabelsPage }))
const NewAdjustmentPage = lazy(async () => ({
  default: (await import('@/features/stock/AdjustmentPage')).NewAdjustmentPage,
}))
const AdjustmentPage = lazy(async () => ({
  default: (await import('@/features/stock/AdjustmentPage')).AdjustmentPage,
}))
const AdjustmentsPage = lazy(async () => ({
  default: (await import('@/features/stock/AdjustmentsPage')).AdjustmentsPage,
}))
// The customer page shows the prescriptions feature's timeline in its tab: put together here.
const CustomerPage = lazy(async () => {
  const [{ CustomerPage: Page }, { PrescriptionTimeline }] = await Promise.all([
    import('@/features/customers/CustomerPage'),
    import('@/features/prescriptions/PrescriptionTimeline'),
  ])
  return { default: () => <Page prescriptions={PrescriptionTimeline} /> }
})
const NewPrescriptionPage = lazy(async () => ({
  default: (await import('@/features/prescriptions/PrescriptionFormPage')).NewPrescriptionPage,
}))
const CorrectPrescriptionPage = lazy(async () => ({
  default: (await import('@/features/prescriptions/PrescriptionFormPage')).CorrectPrescriptionPage,
}))
const PrintCardPage = lazy(async () => ({
  default: (await import('@/features/prescriptions/PrintCardPage')).PrintCardPage,
}))
const RolesPage = lazy(async () => ({ default: (await import('@/features/roles/RolesPage')).RolesPage }))
const UsersPage = lazy(async () => ({ default: (await import('@/features/users/UsersPage')).UsersPage }))
const UserDetailPage = lazy(async () => ({
  default: (await import('@/features/users/UserDetailPage')).UserDetailPage,
}))
const AuditPage = lazy(async () => ({ default: (await import('@/features/audit/AuditPage')).AuditPage }))
const SettingsPage = lazy(async () => ({ default: (await import('@/features/settings/SettingsPage')).SettingsPage }))
const ProfilePage = lazy(async () => ({ default: (await import('@/features/profile/ProfilePage')).ProfilePage }))

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route element={<RequireAuth />}>
        {/* Outside the shell: nothing else is reachable until a temporary password is replaced. */}
        <Route path={CHANGE_PASSWORD_PATH} element={<ChangePasswordPage />} />
        {/* The exam card prints alone: no shell around it. */}
        <Route element={<RequirePermission permission="customers.view" />}>
          <Route
            path="/prescriptions/:id/print"
            element={
              <Suspense fallback={<Loader />}>
                <PrintCardPage />
              </Suspense>
            }
          />
        </Route>
        {/* Labels print alone too. */}
        <Route element={<RequirePermission permission="products.view" />}>
          <Route
            path="/labels"
            element={
              <Suspense fallback={<Loader />}>
                <LabelsPage />
              </Suspense>
            }
          />
        </Route>
        <Route element={<AppShell />}>
          <Route index element={<HomePage />} />
          <Route path={screens.profile.path} element={<ProfilePage />} />
          <Route path={screens.settings.path} element={<SettingsPage />} />
          <Route path={`${screens.settings.path}/:section`} element={<SettingsPage />} />
          <Route element={<RequirePermission permission={screens.customers.permission} />}>
            <Route path={screens.customers.path} element={<CustomersPage />} />
            <Route path={`${screens.customers.path}/:id`} element={<CustomerPage />} />
          </Route>
          <Route element={<RequirePermission permission={screens.products.permission} />}>
            <Route path={screens.products.path} element={<ProductsPage />} />
            <Route element={<RequirePermission permission="products.manage" />}>
              <Route path={`${screens.products.path}/new`} element={<NewProductPage />} />
              <Route path={`${screens.products.path}/:id/edit`} element={<EditProductPage />} />
            </Route>
            <Route path={`${screens.products.path}/:id`} element={<ProductPage />} />
          </Route>
          <Route element={<RequirePermission permission={screens.stock.permission} />}>
            <Route path={screens.stock.path} element={<StockPage />} />
            <Route path={`${screens.stock.path}/adjustments`} element={<AdjustmentsPage />} />
            <Route element={<RequirePermission permission="stock.adjust" />}>
              <Route path={`${screens.stock.path}/adjustments/new`} element={<NewAdjustmentPage />} />
            </Route>
            <Route path={`${screens.stock.path}/adjustments/:id`} element={<AdjustmentPage />} />
          </Route>
          <Route element={<RequirePermission permission="customers.view" />}>
            <Route element={<RequirePermission permission="prescriptions.create" />}>
              <Route path={`${screens.customers.path}/:id/prescriptions/new`} element={<NewPrescriptionPage />} />
              <Route path="/prescriptions/:id/correct" element={<CorrectPrescriptionPage />} />
            </Route>
          </Route>
          <Route element={<RequirePermission permission={screens.branches.permission} />}>
            <Route path={screens.branches.path} element={<BranchesPage />} />
          </Route>
          <Route element={<RequirePermission permission={screens.roles.permission} />}>
            <Route path={screens.roles.path} element={<RolesPage />} />
          </Route>
          <Route element={<RequirePermission permission={screens.users.permission} />}>
            <Route path={screens.users.path} element={<UsersPage />} />
            <Route path={`${screens.users.path}/:id`} element={<UserDetailPage />} />
          </Route>
          <Route element={<RequirePermission permission={screens.audit.permission} />}>
            <Route path={screens.audit.path} element={<AuditPage />} />
          </Route>
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Route>
    </Routes>
  )
}
