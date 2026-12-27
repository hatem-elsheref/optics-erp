<?php

namespace App\Providers;

use App\Shared\Http\CodedValidator;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        // ErrorEnvelope needs to know which rule produced each message.
        Validator::resolver(fn (...$arguments) => new CodedValidator(...$arguments));
    }
}
