import {
  ArrowLeftRightIcon,
  BoxesIcon,
  BuildingIcon,
  ContactRoundIcon,
  HistoryIcon,
  HomeIcon,
  PackageIcon,
  ShoppingCartIcon,
  SettingsIcon,
  ShieldIcon,
  TruckIcon,
  UserIcon,
  UsersIcon,
} from 'lucide-react'

/** The screens in the sidebar. The routes (`AppRoutes`) take their path and permission from here. */
export const screens = {
  home: { path: '/', label: 'nav.home', icon: HomeIcon, permission: null },
  customers: { path: '/customers', label: 'nav.customers', icon: ContactRoundIcon, permission: 'customers.view' },
  products: { path: '/products', label: 'nav.products', icon: PackageIcon, permission: 'products.view' },
  stock: { path: '/stock', label: 'nav.stock', icon: BoxesIcon, permission: 'products.view' },
  transfers: {
    path: '/stock/transfers',
    label: 'nav.transfers',
    icon: ArrowLeftRightIcon,
    permission: ['products.view', 'stock.transfer'],
  },
  suppliers: { path: '/suppliers', label: 'nav.suppliers', icon: TruckIcon, permission: 'suppliers.view' },
  purchases: {
    path: '/purchases',
    label: 'nav.purchases',
    icon: ShoppingCartIcon,
    permission: ['purchases.manage', 'suppliers.view'],
  },
  branches: { path: '/branches', label: 'nav.branches', icon: BuildingIcon, permission: 'branches.manage' },
  roles: { path: '/roles', label: 'nav.roles', icon: ShieldIcon, permission: ['roles.manage', 'users.manage'] },
  users: { path: '/users', label: 'nav.users', icon: UsersIcon, permission: 'users.manage' },
  audit: { path: '/audit', label: 'nav.audit', icon: HistoryIcon, permission: 'audit.view' },
  profile: { path: '/profile', label: 'nav.profile', icon: UserIcon, permission: null },
  settings: { path: '/settings', label: 'nav.settings', icon: SettingsIcon, permission: null },
} as const
