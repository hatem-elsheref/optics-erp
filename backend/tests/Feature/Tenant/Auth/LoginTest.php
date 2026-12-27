<?php

declare(strict_types=1);

use App\Modules\Audit\Enums\Severity;
use App\Modules\Audit\Models\AuditEvent;
use App\Modules\Auth\Models\User;
use App\Modules\Branches\Models\Branch;
use App\Modules\Platform\Enums\TenantStatus;
use App\Modules\Platform\Models\Tenant;
use App\Shared\Tenancy\TenantProfile;
use Illuminate\Cookie\CookieValuePrefix;
use Illuminate\Support\Facades\DB;
use Tests\Support\SpaBrowser;

beforeEach(function () {
    $this->browser = new SpaBrowser($this, rtrim($this->tenantUrl('/'), '/'));
    $this->user = User::factory()->owner()->create(['phone' => '+201001234567', 'username' => 'mona', 'password' => 'secret-pass']);
    $this->login = fn (string $login, string $password = 'secret-pass') => $this->browser
        ->send('POST', '/api/auth/login', ['login' => $login, 'password' => $password]);
});

it('logs in by phone in local form', function () {
    ($this->login)('01001234567')
        ->assertOk()
        ->assertJsonPath('data.id', $this->user->id)
        ->assertJsonPath('data.phone', '+201001234567')
        ->assertJsonPath('data.role.slug', 'owner');

    expect($this->user->fresh()->last_login_at)->not->toBeNull()
        ->and(DB::table('sessions')->where('user_id', $this->user->id)->count())->toBe(1);
});

it('logs in by username', function () {
    ($this->login)('mona')->assertOk()->assertJsonPath('data.username', 'mona');
});

it('gives the session a new id on login', function () {
    $this->browser->send('GET', '/sanctum/csrf-cookie');
    $before = DB::table('sessions')->value('id');

    ($this->login)('mona')->assertOk();

    expect($before)->not->toBeNull()
        ->and(DB::table('sessions')->where('id', $before)->exists())->toBeFalse();
});

it('rotates the CSRF token on login', function () {
    // The cookie is encrypted afresh each time, so the token inside it is what is compared.
    $token = fn (): string => CookieValuePrefix::remove(app('encrypter')->decrypt($this->browser->cookies['XSRF-TOKEN'], false));
    $this->browser->send('GET', '/sanctum/csrf-cookie');
    $before = $token();

    ($this->login)('mona')->assertOk();

    expect($token())->not->toBe($before);
});

it('rejects a wrong password with invalid_credentials', function (string $login) {
    ($this->login)($login, 'nope-nope')->assertStatus(422)->assertJsonPath('errors.login.0.code', 'invalid_credentials');

    $this->browser->send('GET', '/api/auth/me')->assertStatus(401);
})->with(['mona', 'nobody', '01009999999']);

it('rejects an inactive user with account_inactive', function () {
    $this->user->update(['is_active' => false]);

    ($this->login)('mona')->assertStatus(422)->assertJsonPath('errors.login.0.code', 'account_inactive');
    // The password is what shows the account is theirs; without it nothing is said about it.
    ($this->login)('mona', 'nope-nope')->assertStatus(422)->assertJsonPath('errors.login.0.code', 'invalid_credentials');

    $this->browser->send('GET', '/api/auth/me')->assertStatus(401);
});

it('rate limits after 5 failures', function () {
    foreach (range(1, 5) as $attempt) {
        ($this->login)('mona', 'nope-nope')->assertStatus(422);
    }

    ($this->login)('mona')->assertStatus(429)->assertJsonPath('errors.login.0.code', 'too_many_attempts');
    // The phone in either form is one bucket, a different login is another.
    ($this->login)('MONA')->assertStatus(429);
    ($this->login)('01001234567')->assertOk();
});

it('counts both forms of a phone number together', function () {
    foreach (range(1, 5) as $attempt) {
        ($this->login)('01001234567', 'nope-nope')->assertStatus(422);
    }

    ($this->login)('+20 100 123 4567')->assertStatus(429);
});

it('starts counting again after a successful login', function () {
    foreach (range(1, 4) as $attempt) {
        ($this->login)('mona', 'nope-nope')->assertStatus(422);
    }
    ($this->login)('mona')->assertOk();

    foreach (range(1, 5) as $attempt) {
        ($this->login)('mona', 'nope-nope')->assertStatus(422);
    }
});

it('audits success and failure', function () {
    ($this->login)('mona', 'nope-nope')->assertStatus(422);
    ($this->login)('mona')->assertOk();

    $failed = AuditEvent::query()->where('event', 'auth.login_failed')->sole();
    $success = AuditEvent::query()->where('event', 'auth.login')->sole();

    expect($failed->severity)->toBe(Severity::Warning)
        ->and($failed->actor_id)->toBeNull()
        ->and($failed->subject_id)->toBe($this->user->id)
        ->and($failed->subject_label)->toBe($this->user->name)
        ->and(json_encode($failed->getAttributes()))->not->toContain('nope-nope')
        ->and($success->actor_id)->toBe($this->user->id)
        ->and($success->subject_id)->toBe($this->user->id);
});

it('never stores what was typed when no account matched', function (string $typed, string $label) {
    ($this->login)($typed, 'whatever-pass')->assertStatus(422);

    $failed = AuditEvent::query()->where('event', 'auth.login_failed')->sole();

    expect($failed->subject_label)->toBe($label)
        ->and($failed->subject_id)->toBeNull()
        ->and(json_encode($failed->getAttributes(), JSON_UNESCAPED_UNICODE))->not->toContain($typed);
})->with([
    'a password typed as the login' => ['S3cret-Passw0rd!', 'S3c…(16)'],
    'arabic' => ['كلمةالسر', 'كلم…(8)'],
    'shorter than the mask' => ['abc', 'ab…(3)'],
]);

it('records the branches of who signs in, or fails to', function () {
    $branch = Branch::factory()->create();
    $this->user->branches()->attach($branch->id);

    ($this->login)('mona', 'nope-nope')->assertStatus(422);
    ($this->login)('nobody', 'nope-nope')->assertStatus(422);
    ($this->login)('mona')->assertOk();

    $events = AuditEvent::query()->orderBy('id')->get();

    expect($events->pluck('branch_ids')->all())->toBe([[$branch->id], null, [$branch->id]]);
});

it('still allows login when the tenant is suspended', function () {
    $original = Tenant::findOrFail('test')->only('status');
    Tenant::findOrFail('test')->update(['status' => TenantStatus::Suspended]);
    TenantProfile::forget('test');

    try {
        ($this->login)('mona')->assertOk()->assertJsonPath('data.tenant.status', 'suspended');
        $this->browser->send('GET', '/api/auth/me')->assertOk();
        $this->browser->send('POST', '/api/auth/logout')->assertNoContent();
    } finally {
        Tenant::findOrFail('test')->update($original);
        TenantProfile::forget('test');
    }
});

it('validates the login body', function () {
    $this->browser->send('POST', '/api/auth/login')
        ->assertStatus(422)
        ->assertJsonPath('errors.login.0.code', 'required')
        ->assertJsonPath('errors.password.0.code', 'required');
});

it('logs out and ends the session', function () {
    ($this->login)('mona')->assertOk();

    $this->browser->send('POST', '/api/auth/logout')->assertNoContent();

    $this->browser->send('GET', '/api/auth/me')->assertStatus(401);
    expect(DB::table('sessions')->where('user_id', $this->user->id)->exists())->toBeFalse();
});
