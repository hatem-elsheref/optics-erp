import { createBrowserRouter, RouterProvider } from 'react-router'

import { AppRoutes } from '@/AppRoutes'

const router = createBrowserRouter([{ path: '*', element: <AppRoutes /> }])

export function App() {
  return <RouterProvider router={router} />
}
