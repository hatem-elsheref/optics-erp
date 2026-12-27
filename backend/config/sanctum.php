<?php

use Illuminate\Cookie\Middleware\EncryptCookies;
use Illuminate\Foundation\Http\Middleware\ValidateCsrfToken;
use Laravel\Sanctum\Http\Middleware\AuthenticateSession;
use Laravel\Sanctum\Sanctum;

return [

    // The SPA is served by the shop's own host, so that host is always stateful, whatever its port.
    'stateful' => [
        ...array_filter(explode(',', (string) env('SANCTUM_STATEFUL_DOMAINS', ''))),
        Sanctum::$currentRequestHostPlaceholder,
    ],

    // Sanctum's own csrf-cookie route would start a session before a tenant is chosen; the Auth module registers it.
    'routes' => false,

    'guard' => ['web'],

    'expiration' => null,

    'token_prefix' => env('SANCTUM_TOKEN_PREFIX', ''),

    'middleware' => [
        'authenticate_session' => AuthenticateSession::class,
        'encrypt_cookies' => EncryptCookies::class,
        'validate_csrf_token' => ValidateCsrfToken::class,
    ],

];
