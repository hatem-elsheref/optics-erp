<?php

use App\Modules\Branches\Provider as BranchesProvider;
use App\Modules\Platform\Provider as PlatformProvider;
use App\Providers\AppServiceProvider;
use App\Providers\TenancyServiceProvider;

return [
    AppServiceProvider::class,
    TenancyServiceProvider::class,
    PlatformProvider::class,
    BranchesProvider::class,
];
