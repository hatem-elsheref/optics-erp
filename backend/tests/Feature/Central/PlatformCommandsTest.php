<?php

declare(strict_types=1);

use App\Modules\Audit\Models\AuditEvent;
use App\Modules\Auth\Models\User;
use App\Modules\Platform\Actions\OnboardTenant;
use App\Modules\Platform\Enums\TenantStatus;
use App\Modules\Platform\Models\PlatformAuditEvent;
use App\Modules\Platform\Models\Tenant;
use App\Shared\Tenancy\TenantProfile;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Route;
use Symfony\Component\Console\Output\BufferedOutput;
use Tests\Support\ExplodingSeeder;
use Tests\Support\SpaBrowser;
use Tests\Support\UsesTenant;
use Tests\Support\WithoutTenantTransaction;

// Onboarding creates databases, so nothing here runs inside a transaction: everything made is removed by hand.
// UsesTenant only prepares the central test database; the commands run in the central context.
uses(UsesTenant::class, WithoutTenantTransaction::class);

// "zz-onb-" so a database made here can never be a developer's own shop.
const SHOP = 'zz-onb-shop';
const RESERVED = ['www', 'api', 'admin', 'app', 'mail', 'central', 'platform', 'static', 'assets'];

beforeEach(function () {
    tenancy()->end();
});

afterEach(function () {
    tenancy()->end();

    // Only tenants the test database knows about: never a database found by name alone.
    // Reserved names too, should a run ever let one through.
    foreach (Tenant::query()->where('id', 'like', 'zz-onb-%')->orWhereIn('id', RESERVED)->get() as $tenant) {
        if ($tenant->database()->manager()->databaseExists($tenant->database()->getName())) {
            $tenant->database()->manager()->deleteDatabase($tenant);
        }

        $tenant->domains()->delete();
        Tenant::withoutEvents(fn () => $tenant->delete());
        TenantProfile::forget($tenant->id);
    }

    DB::table('platform_audit_events')->delete();
});

/** The database a shop of this name gets, under the configured prefix. */
function shopDb(string $name = SHOP): string
{
    return config('tenancy.database.prefix').str_replace('-', '_', $name).config('tenancy.database.suffix');
}

/** @param  array<string, mixed>  $options */
function onboard(array $options = [], string $name = SHOP): array
{
    return platform('platform:onboard', $options + [
        'name' => $name,
        '--owner-name' => 'Mona Adel',
        '--owner-phone' => '010 1234-5678',
        '--branch-name' => 'Nasr City',
        '--branch-code' => 'nsr',
    ]);
}

/**
 * Its own buffer: Artisan::output() would give that of the migrate and seed calls made inside onboarding.
 *
 * @param  array<string, mixed>  $arguments
 * @return array{int, string}
 */
function platform(string $command, array $arguments = []): array
{
    $output = new BufferedOutput;

    return [Artisan::call($command, $arguments, $output), $output->fetch()];
}

function databaseExists(string $database): bool
{
    return DB::select('select 1 from information_schema.schemata where schema_name = ?', [$database]) !== [];
}

function printedPassword(string $output): string
{
    preg_match('/Password \(shown once\): (\S+)/', $output, $match);

    return $match[1] ?? '';
}

/** @return array<string, mixed> what is in the shop's database */
function shopRows(string $name = SHOP): array
{
    return Tenant::findOrFail($name)->run(fn (): array => [
        'branches' => DB::table('branches')->pluck('code')->all(),
        'roles' => DB::table('roles')->orderBy('slug')->pluck('slug')->all(),
        'users' => DB::table('users')->pluck('phone')->all(),
        'assigned' => DB::table('branch_user')->count(),
        'audit' => DB::table('audit_events')->orderBy('event')->get(['event', 'actor_id', 'actor_name'])
            ->map(fn ($row) => (array) $row)->all(),
    ]);
}

it('onboards a shop with branch, owner and starter roles', function () {
    $this->freezeSecond();

    [$code, $output] = onboard();

    $password = printedPassword($output);
    expect($code)->toBe(0)
        ->and(strlen($password))->toBe(12)
        ->and($output)->toContain('http://'.SHOP.'.optics.test:8000');

    $tenant = Tenant::findOrFail(SHOP);
    expect($tenant->name)->toBe(SHOP)
        ->and($tenant->status)->toBe(TenantStatus::Trial)
        ->and($tenant->trial_ends_at->equalTo(now()->addDays(14)))->toBeTrue()
        ->and($tenant->max_branches)->toBe(1)
        ->and($tenant->max_users)->toBe(5)
        ->and($tenant->domains()->pluck('domain')->all())->toBe([SHOP.'.optics.test']);

    expect(shopRows())->toBe([
        'branches' => ['NSR'],
        'roles' => ['cashier', 'lab_technician', 'optometrist', 'owner', 'storekeeper'],
        'users' => ['+201012345678'],
        'assigned' => 1,
        'audit' => [
            ['event' => 'branch.created', 'actor_id' => null, 'actor_name' => 'platform'],
            ['event' => 'user.created', 'actor_id' => null, 'actor_name' => 'platform'],
        ],
    ]);

    $browser = new SpaBrowser($this, 'http://'.SHOP.'.optics.test:8000');
    $browser->send('POST', '/api/auth/login', ['login' => '01012345678', 'password' => $password])->assertOk();
});

it('takes the trial length, limits, domain and owner username given', function () {
    $this->freezeSecond();

    [$code] = onboard([
        '--domain' => 'zz-onb-other-name.optics.test',
        '--trial-days' => '30',
        '--max-branches' => '3',
        '--max-users' => '9',
        '--owner-username' => 'mona',
    ]);

    $tenant = Tenant::findOrFail(SHOP);
    expect($code)->toBe(0)
        ->and($tenant->trial_ends_at->equalTo(now()->addDays(30)))->toBeTrue()
        ->and($tenant->max_branches)->toBe(3)
        ->and($tenant->max_users)->toBe(9)
        ->and($tenant->domains()->pluck('domain')->all())->toBe(['zz-onb-other-name.optics.test'])
        ->and($tenant->run(fn () => User::query()->value('username')))->toBe('mona');
});

it('treats an empty username as none', function () {
    onboard(['--owner-username' => '']);

    expect(Tenant::findOrFail(SHOP)->run(fn () => User::query()->value('username')))->toBeNull();
});

it('is safe to run twice', function () {
    onboard();
    Artisan::call('platform:suspend', ['tenant' => SHOP]);
    $before = shopRows();
    $events = PlatformAuditEvent::query()->count();

    [$code, $output] = onboard(['--owner-phone' => '01112345678', '--branch-code' => 'second']);

    expect($code)->toBe(0)
        ->and($output)->toContain('already onboarded')
        ->and($output)->not->toContain('Password')
        ->and(shopRows())->toBe($before)
        ->and(Tenant::findOrFail(SHOP)->status)->toBe(TenantStatus::Suspended)
        ->and(PlatformAuditEvent::query()->count())->toBe($events);
});

it('finishes a shop that exists without an owner, leaving its profile as it was', function () {
    // The blueprint's command assumes "tenant_" unless told.
    Artisan::call('tenant:create', ['name' => SHOP, '--database' => shopDb()]);
    Tenant::findOrFail(SHOP)->update(['name' => 'Kept', 'status' => TenantStatus::Suspended, 'max_branches' => 4, 'max_users' => 20]);
    $before = Tenant::findOrFail(SHOP)->only(['name', 'status', 'trial_ends_at', 'max_branches', 'max_users']);

    [$code, $output] = onboard(['--max-users' => '2']);

    expect($code)->toBe(0)
        ->and(printedPassword($output))->not->toBe('')
        ->and($output)->toContain('left as they were')
        ->and(shopRows()['users'])->toBe(['+201012345678'])
        ->and(Tenant::findOrFail(SHOP)->only(array_keys($before)))->toBe($before)
        ->and(PlatformAuditEvent::query()->sole()->data)->not->toHaveKeys(['max_users', 'trial_days']);
});

it('names a new shop database with the configured prefix', function () {
    expect(onboard()[0])->toBe(0);

    $database = Tenant::findOrFail(SHOP)->database()->getName();

    expect($database)->toStartWith((string) config('tenancy.database.prefix'))
        ->and($database)->toBe(shopDb())
        ->and(databaseExists($database))->toBeTrue();
});

it('counts the prefix against the database name limit', function () {
    // A valid shop name of 63 characters, one over the 64 once any prefix of two or more is added.
    [$code, $output] = onboard(name: 'zz-onb-'.str_repeat('a', 56));

    expect($code)->toBe(1)
        ->and($output)->toContain('Invalid database name')
        ->and(Tenant::query()->where('id', 'like', 'zz-onb-%')->exists())->toBeFalse();
});

it('never removes a shop it did not create', function () {
    // The blueprint's command assumes "tenant_" unless told.
    Artisan::call('tenant:create', ['name' => SHOP, '--database' => shopDb()]);
    User::creating(fn () => throw new RuntimeException('boom'));

    try {
        [$code, $output] = onboard();
    } finally {
        User::flushEventListeners();
    }

    expect($code)->toBe(1)
        ->and($output)->toContain('boom')
        ->and(Tenant::find(SHOP))->not->toBeNull()
        ->and(DB::table('domains')->where('tenant_id', SHOP)->exists())->toBeTrue()
        ->and(databaseExists(shopDb()))->toBeTrue();
});

it('refuses while another run is onboarding the same name, touching nothing', function () {
    // A second connection: MySQL lets the holder of a lock take it again.
    config()->set('database.connections.other_run', config('database.connections.'.config('database.default')));
    $other = DB::connection('other_run');
    $lock = OnboardTenant::lockName(SHOP);

    expect((int) $other->scalar('select get_lock(?, 0)', [$lock]))->toBe(1);

    try {
        [$code, $output] = onboard();

        expect($code)->toBe(1)
            ->and($output)->toContain('already being onboarded')
            ->and(Tenant::find(SHOP))->toBeNull()
            ->and(databaseExists(shopDb()))->toBeFalse();
    } finally {
        DB::purge('other_run');
    }

    expect(onboard()[0])->toBe(0)
        // Released once done.
        ->and((int) DB::scalar('select is_free_lock(?)', [$lock]))->toBe(1);
});

it('says what was left behind when cleaning up fails too', function () {
    config()->set('blueprint.tenant_seeder', ExplodingSeeder::class);
    $broken = true;
    DB::connection()->beforeExecuting(function (string $query) use (&$broken): void {
        if ($broken && str_starts_with(strtolower($query), 'drop database')) {
            throw new RuntimeException('cannot drop');
        }
    });

    try {
        [$code, $output] = onboard();
    } finally {
        $broken = false;
    }

    expect($code)->toBe(1)
        ->and($output)->toContain('boom', 'cannot drop', 'left behind', shopDb(), SHOP.'.optics.test');
});

it('refuses reserved names and domains', function (array $options, string $name = SHOP) {
    [$code, $output] = onboard($options, $name);

    expect($code)->toBe(1)
        ->and($output)->toContain('reserved')
        ->and(Tenant::query()->whereKey([$name, SHOP])->exists())->toBeFalse()
        ->and(databaseExists(shopDb($name)))->toBeFalse()
        ->and(databaseExists(shopDb()))->toBeFalse();
})->with([
    ...collect(RESERVED)
        ->mapWithKeys(fn (string $name): array => ["name {$name}" => [[], $name]])->all(),
    'domain' => [['--domain' => 'api.optics.test']],
    'a label deeper in the domain' => [['--domain' => 'www.zz-onb.optics.test']],
]);

it('trims what is typed, as the API does', function () {
    [$code] = onboard([
        '--owner-name' => '  Mona Adel  ',
        '--owner-phone' => ' 01012345678 ',
        '--owner-username' => ' mona ',
        '--branch-name' => ' Nasr City ',
        '--branch-code' => ' nsr ',
    ], ' '.SHOP.' ');

    expect($code)->toBe(0)
        ->and(Tenant::findOrFail(SHOP)->run(fn (): array => [
            DB::table('users')->value('name'),
            DB::table('users')->value('phone'),
            DB::table('users')->value('username'),
            DB::table('branches')->value('name'),
            DB::table('branches')->value('code'),
        ]))->toBe(['Mona Adel', '+201012345678', 'mona', 'Nasr City', 'NSR']);
});

it('refuses invalid input and creates nothing', function (array $options, string $message, string $name = SHOP) {
    [$code, $output] = onboard($options, $name);

    expect($code)->toBe(1)
        ->and($output)->toContain($message)
        ->and(Tenant::query()->where('id', 'like', 'zz-onb-%')->exists())->toBeFalse()
        ->and(databaseExists(shopDb()))->toBeFalse();
})->with([
    'bad tenant name' => [[], 'Invalid tenant name', 'ZZ_Shop'],
    'bad domain' => [['--domain' => 'shop.example.com'], 'Invalid domain'],
    'missing owner name' => [['--owner-name' => ''], '--owner-name'],
    'blank owner name' => [['--owner-name' => '   '], '--owner-name'],
    'landline phone' => [['--owner-phone' => '0223456789'], '--owner-phone'],
    'missing branch name' => [['--branch-name' => ''], '--branch-name'],
    'branch code with a space' => [['--branch-code' => 'ns r'], '--branch-code'],
    'branch code too long' => [['--branch-code' => str_repeat('a', 17)], '--branch-code'],
    'phone-like username' => [['--owner-username' => '01012345678'], '--owner-username'],
    'zero trial days' => [['--trial-days' => '0'], '--trial-days'],
    'zero users' => [['--max-users' => '0'], '--max-users'],
    'branches not a number' => [['--max-branches' => 'two'], '--max-branches'],
]);

it('refuses a domain or database that is already taken and leaves it alone', function () {
    DB::statement('create database '.shopDb());

    try {
        [$code, $output] = onboard();

        expect($code)->toBe(1)
            ->and($output)->toContain('already exists')
            ->and(databaseExists(shopDb()))->toBeTrue()
            ->and(Tenant::find(SHOP))->toBeNull();
    } finally {
        DB::statement('drop database '.shopDb());
    }

    onboard(name: 'zz-onb-first');
    [$code, $output] = onboard(['--domain' => 'zz-onb-first.optics.test']);

    expect($code)->toBe(1)
        ->and($output)->toContain('already belongs to')
        ->and(Tenant::find(SHOP))->toBeNull();
});

it('removes a half-made shop so the same name can be tried again', function (Closure $break, Closure $repair) {
    $break();

    [$code, $output] = onboard();

    expect($code)->toBe(1)
        ->and($output)->toContain('boom')
        ->and(tenancy()->initialized)->toBeFalse()
        ->and(Tenant::find(SHOP))->toBeNull()
        ->and(DB::table('domains')->where('tenant_id', SHOP)->exists())->toBeFalse()
        ->and(databaseExists(shopDb()))->toBeFalse()
        ->and(PlatformAuditEvent::query()->exists())->toBeFalse();

    $repair();

    expect(onboard()[0])->toBe(0);
})->with([
    'while seeding roles' => [
        fn () => config()->set('blueprint.tenant_seeder', ExplodingSeeder::class),
        fn () => config()->set('blueprint.tenant_seeder', 'Database\\Seeders\\TenantSeeder'),
    ],
    'while creating the owner' => [
        fn () => User::creating(fn () => throw new RuntimeException('boom')),
        fn () => User::flushEventListeners(),
    ],
]);

it('suspends, activates and changes limits, clearing the cached profile', function () {
    onboard(['--max-branches' => '2']);
    Route::middleware(['api', 'tenant'])->post('api/_probe/thing', fn () => ['data' => 'ok']);

    $url = 'http://'.SHOP.'.optics.test:8000/api/_probe/thing';
    $write = function () use ($url) {
        tenancy()->end();

        return $this->postJson($url);
    };
    $write()->assertOk();

    expect(Artisan::call('platform:suspend', ['tenant' => SHOP]))->toBe(0);
    $write()->assertStatus(402)->assertJsonPath('errors.tenant.0.code', 'tenant_suspended');

    tenancy()->end();
    expect(Artisan::call('platform:activate', ['tenant' => SHOP]))->toBe(0);
    $write()->assertOk();
    expect(Tenant::findOrFail(SHOP)->status)->toBe(TenantStatus::Active);

    tenancy()->end();
    expect(Artisan::call('platform:limits', ['tenant' => SHOP, '--max-users' => '7', '--trial-ends' => '2031-03-05']))->toBe(0);

    $tenant = Tenant::findOrFail(SHOP);
    expect($tenant->max_users)->toBe(7)
        ->and($tenant->max_branches)->toBe(2)
        ->and($tenant->trial_ends_at->toDateTimeString())->toBe('2031-03-05 23:59:59')
        ->and($tenant->run(fn () => TenantProfile::current()->maxUsers))->toBe(7);
});

it('warns when a limit goes below what is in use', function () {
    onboard();
    Tenant::findOrFail(SHOP)->run(function (): void {
        User::factory()->create();
        User::factory()->inactive()->create();
    });

    [$code, $output] = platform('platform:limits', ['tenant' => SHOP, '--max-users' => '1']);

    expect($code)->toBe(0)
        ->and($output)->toContain('2 active users')
        ->and(Tenant::findOrFail(SHOP)->max_users)->toBe(1);
});

it('refuses bad limits and unknown tenants', function (string $command, array $arguments, string $message) {
    onboard();
    $before = Tenant::findOrFail(SHOP)->getAttributes();
    $events = PlatformAuditEvent::query()->count();

    [$code, $output] = platform($command, $arguments);

    expect($code)->toBe(1)
        ->and($output)->toContain($message)
        ->and(Tenant::findOrFail(SHOP)->getAttributes())->toBe($before)
        ->and(PlatformAuditEvent::query()->count())->toBe($events);
})->with([
    'nothing to change' => ['platform:limits', ['tenant' => SHOP], 'Nothing to change'],
    'zero' => ['platform:limits', ['tenant' => SHOP, '--max-users' => '0'], '--max-users'],
    'empty users' => ['platform:limits', ['tenant' => SHOP, '--max-users' => ''], '--max-users'],
    'empty branches' => ['platform:limits', ['tenant' => SHOP, '--max-branches' => ''], '--max-branches'],
    'empty date' => ['platform:limits', ['tenant' => SHOP, '--trial-ends' => ''], '--trial-ends'],
    'not a date' => ['platform:limits', ['tenant' => SHOP, '--trial-ends' => '05/03/2031'], '--trial-ends'],
    'impossible date' => ['platform:limits', ['tenant' => SHOP, '--trial-ends' => '2031-02-30'], '--trial-ends'],
    'limits of nobody' => ['platform:limits', ['tenant' => 'zz-onb-nobody', '--max-users' => '3'], 'No tenant'],
    'suspend nobody' => ['platform:suspend', ['tenant' => 'zz-onb-nobody'], 'No tenant'],
    'activate nobody' => ['platform:activate', ['tenant' => 'zz-onb-nobody'], 'No tenant'],
]);

it('lists tenants with their status, limits and usage', function () {
    onboard(['--max-branches' => '2']);

    [$code, $output] = platform('platform:tenants');
    expect($code)->toBe(0);

    $row = collect(explode("\n", $output))->first(fn (string $line): bool => str_contains($line, SHOP));
    expect($row)->toContain(SHOP.'.optics.test', 'trial', now()->addDays(14)->toDateString(), '1/2', '1/5');
});

it('records platform audit events', function () {
    onboard();
    Artisan::call('platform:suspend', ['tenant' => SHOP]);
    Artisan::call('platform:activate', ['tenant' => SHOP]);
    Artisan::call('platform:limits', ['tenant' => SHOP, '--max-users' => '8']);

    $events = PlatformAuditEvent::query()->orderBy('id')->get();

    expect($events->pluck('event')->all())->toBe(['tenant.onboarded', 'tenant.suspended', 'tenant.activated', 'tenant.limits_changed'])
        ->and($events->pluck('tenant_id')->unique()->all())->toBe([SHOP])
        ->and($events->pluck('actor_name')->unique()->all())->toBe(['cli'])
        ->and($events->whereNull('occurred_at'))->toBeEmpty()
        ->and($events->last()->data)->toEqual(['before' => ['max_users' => 5], 'after' => ['max_users' => 8]])
        ->and(json_encode($events->pluck('data')))->not->toContain('password');

    expect(fn () => $events->first()->delete())->toThrow(LogicException::class);
});

it('resets a password by phone or username, once printed, signing the person out', function (string $login) {
    onboard(['--owner-username' => 'mona']);
    $tenant = Tenant::findOrFail(SHOP);
    $tenant->run(function () {
        $owner = User::query()->sole();
        DB::table('sessions')->insert(['id' => 'open', 'user_id' => $owner->id, 'payload' => '', 'last_activity' => time()]);
    });
    tenancy()->end();

    [$code, $output] = platform('platform:reset-password', ['tenant' => SHOP, 'login' => $login]);

    expect($code)->toBe(0)->and(tenancy()->initialized)->toBeFalse();
    $password = printedPassword($output);

    $tenant->run(function () use ($password) {
        $owner = User::query()->sole();
        $event = AuditEvent::query()->where('event', 'user.password_reset')->sole();

        expect($password)->not->toBe('')
            ->and(Hash::check($password, $owner->password))->toBeTrue()
            ->and(DB::table('sessions')->count())->toBe(0)
            ->and($event->actor_id)->toBeNull()
            ->and($event->actor_name)->toBe('platform')
            ->and($event->subject_id)->toBe($owner->id)
            ->and($event->branch_ids)->toBe($owner->assignedBranchIds())
            ->and(json_encode($event->getAttributes()))->not->toContain($password);
    });
    tenancy()->end();

    $platform = PlatformAuditEvent::query()->where('event', 'tenant.password_reset')->sole();
    expect($platform->tenant_id)->toBe(SHOP)
        ->and(json_encode($platform->getAttributes()))->not->toContain($password);
})->with(['010 1234-5678', '+201012345678', 'mona']);

it('refuses to reset a password it cannot place', function (string $tenant, string $login, string $message) {
    onboard();

    [$code, $output] = platform('platform:reset-password', ['tenant' => $tenant, 'login' => $login]);

    expect($code)->toBe(1)
        ->and($output)->toContain($message)
        ->not->toContain('Password')
        ->and(tenancy()->initialized)->toBeFalse()
        ->and(PlatformAuditEvent::query()->where('event', 'tenant.password_reset')->exists())->toBeFalse();
})->with([
    'an unknown shop' => ['zz-onb-none', '01012345678', 'No tenant "zz-onb-none".'],
    'an unknown person' => [SHOP, 'nobody', 'No one in "'.SHOP.'" signs in with that login.'],
]);
