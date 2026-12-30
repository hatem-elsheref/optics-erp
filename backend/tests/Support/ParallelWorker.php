<?php

declare(strict_types=1);

namespace Tests\Support;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\ParallelTesting;

/**
 * Keeps each worker of `pest --parallel` to itself: its own central database (`<name>_test_<token>`, Laravel's
 * naming), its own tenant databases (see TestTenants), its own prefix for databases made by onboarding, and its own
 * tenant storage folders. Laravel already gives each worker its own cache prefix and compiled views.
 * Runs only in parallel runs, through Laravel's setUpTestCase hook; a serial run is untouched.
 */
final class ParallelWorker
{
    /** The worker's token, once isolated; null in a serial run. */
    private static ?string $token = null;

    private static ?string $baseDatabase = null;

    private static bool $databaseReady = false;

    /** Called for each new test application, before its traits are set up. */
    public static function register(): void
    {
        ParallelTesting::setUpTestCase(static function (): void {
            self::isolate((string) ParallelTesting::token());
        });
    }

    public static function token(): ?string
    {
        return self::$token;
    }

    /** "" in a serial run, "_<token>" in a parallel one: for names that must not collide between workers. */
    public static function suffix(): string
    {
        return self::$token === null ? '' : '_'.self::$token;
    }

    /** Points the application at this worker's resources; also used again by TestTenants' clean-up at shutdown. */
    public static function isolate(string $token): void
    {
        self::$token = $token;
        $connection = (string) config('database.default');
        self::$baseDatabase ??= (string) config("database.connections.{$connection}.database");
        $database = self::$baseDatabase.'_test_'.$token;

        if (! self::$databaseReady) {
            // Reused across runs: TestTenants migrates it fresh once per process.
            DB::connection($connection)->statement("create database if not exists `{$database}`");
            self::$databaseReady = true;
        }

        DB::purge($connection);
        config([
            "database.connections.{$connection}.database" => $database,
            'tenancy.database.prefix' => config('tenancy.database.prefix')."w{$token}_",
            // storage/tenant_w<token>_<tenant id>: still under the ignored storage/tenant*.
            'tenancy.filesystem.suffix_base' => "tenant_w{$token}_",
        ]);
    }
}
