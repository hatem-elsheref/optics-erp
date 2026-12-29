<?php

use App\Modules\Audit\Provider as AuditProvider;
use App\Modules\Auth\Provider as AuthProvider;
use App\Modules\Branches\Provider as BranchesProvider;
use App\Modules\Cash\Provider as CashProvider;
use App\Modules\Catalog\Provider as CatalogProvider;
use App\Modules\Customers\Provider as CustomersProvider;
use App\Modules\Dashboard\Provider as DashboardProvider;
use App\Modules\Platform\Provider as PlatformProvider;
use App\Modules\Prescriptions\Provider as PrescriptionsProvider;
use App\Modules\Sales\Provider as SalesProvider;
use App\Modules\Stock\Provider as StockProvider;
use App\Modules\Suppliers\Provider as SuppliersProvider;
use App\Providers\AppServiceProvider;
use App\Providers\TenancyServiceProvider;

return [
    AppServiceProvider::class,
    TenancyServiceProvider::class,
    PlatformProvider::class,
    BranchesProvider::class,
    AuthProvider::class,
    AuditProvider::class,
    DashboardProvider::class,
    CustomersProvider::class,
    PrescriptionsProvider::class,
    CatalogProvider::class,
    StockProvider::class,
    SuppliersProvider::class,
    CashProvider::class,
    SalesProvider::class,
];
