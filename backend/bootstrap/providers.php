<?php

use App\Modules\Platform\Provider as PlatformProvider;
use App\Providers\AppServiceProvider;
use App\Providers\TenancyServiceProvider;

return [
    AppServiceProvider::class,
    TenancyServiceProvider::class,
    PlatformProvider::class,
];
