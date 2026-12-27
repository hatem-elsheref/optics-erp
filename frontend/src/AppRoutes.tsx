import { Navigate, Route, Routes } from 'react-router'

import { AppShell } from '@/components/layout/AppShell'
import { EmptyPage } from '@/components/layout/EmptyPage'
import { screens } from '@/components/layout/screens'
import { LoginPage } from '@/features/auth/LoginPage'
import { RequireAuth } from '@/features/auth/RequireAuth'
import { RequirePermission } from '@/features/auth/RequirePermission'
import { HomePage } from '@/features/home/HomePage'

/** A new screen replaces its `EmptyPage` here. */
export function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<RequireAuth />}>
        <Route element={<AppShell />}>
          <Route index element={<HomePage />} />
          <Route path={screens.profile.path} element={<EmptyPage title={screens.profile.label} />} />
          <Route element={<RequirePermission permission={screens.branches.permission} />}>
            <Route path={screens.branches.path} element={<EmptyPage title={screens.branches.label} />} />
          </Route>
          <Route element={<RequirePermission permission={screens.roles.permission} />}>
            <Route path={screens.roles.path} element={<EmptyPage title={screens.roles.label} />} />
          </Route>
          <Route element={<RequirePermission permission={screens.users.permission} />}>
            <Route path={screens.users.path} element={<EmptyPage title={screens.users.label} />} />
          </Route>
          <Route element={<RequirePermission permission={screens.audit.permission} />}>
            <Route path={screens.audit.path} element={<EmptyPage title={screens.audit.label} />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Route>
    </Routes>
  )
}
