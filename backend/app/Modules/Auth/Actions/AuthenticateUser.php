<?php

declare(strict_types=1);

namespace App\Modules\Auth\Actions;

use App\Modules\Audit\Actions\RecordAudit;
use App\Modules\Audit\Data\AuditEntry;
use App\Modules\Audit\Enums\Severity;
use App\Modules\Auth\Data\Credentials;
use App\Modules\Auth\Models\User;
use App\Modules\Auth\Support\PhoneNumber;
use App\Shared\Http\ApiError;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cookie;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;

/** Checks a phone or username and password, signs the person in, and records the attempt either way. */
final class AuthenticateUser
{
    private const ATTEMPTS = 5;

    private const WINDOW_SECONDS = 60;

    public function __construct(private readonly RecordAudit $audit) {}

    public function handle(Credentials $credentials): User
    {
        $phone = PhoneNumber::normalise($credentials->login);
        $key = $this->throttleKey($phone ?? $credentials->login, $credentials->ip);

        // Counted before the password is checked, so guesses sent at the same moment cannot all slip through.
        if (RateLimiter::hit($key, self::WINDOW_SECONDS) > self::ATTEMPTS) {
            ApiError::make('login', 'too_many_attempts', ['seconds' => RateLimiter::availableIn($key)], 429);
        }

        $user = User::query()->where($phone === null ? 'username' : 'phone', $phone ?? $credentials->login)->first();

        if ($user === null) {
            // Spend the time a password check takes, so a missing account does not answer faster.
            Hash::make($credentials->password);
            $this->refuse($credentials, null, 'invalid_credentials');
        }

        if (! Hash::check($credentials->password, $user->password)) {
            $this->refuse($credentials, $user, 'invalid_credentials');
        }

        if (! $user->is_active) {
            $this->refuse($credentials, $user, 'account_inactive');
        }

        RateLimiter::clear($key);
        $guard = Auth::guard('web');

        DB::transaction(function () use ($guard, $user): void {
            // Names the actor; the session is only signed in once the record is committed.
            $guard->setUser($user);
            $user->update(['last_login_at' => now()]);
            $this->audit->handle(new AuditEntry(
                'auth.login',
                subject: $user,
                subjectLabel: $user->name,
                branchIds: $user->assignedBranchIds(),
            ));
        });

        $guard->login($user, $credentials->remember);

        // A recaller left from an earlier sign-in on this browser would outlast the choice just made.
        if (! $credentials->remember && request()->cookies->has($guard->getRecallerName())) {
            Cookie::queue(Cookie::forget($guard->getRecallerName()));
        }

        // A new session id and CSRF token. The guard does this itself today; said here so it does not rest on that.
        session()->regenerate();

        return $user;
    }

    /** Committed before the refusal is thrown, so the failure response does not undo it. */
    private function refuse(Credentials $credentials, ?User $user, string $code): never
    {
        DB::transaction(fn () => $this->audit->handle(new AuditEntry(
            'auth.login_failed',
            Severity::Warning,
            subject: $user,
            subjectLabel: $user->name ?? $this->mask($credentials->login),
            data: ['code' => $code],
            branchIds: $user?->assignedBranchIds() ?? [],
        )));

        ApiError::make('login', $code);
    }

    /**
     * Enough to recognise an attempt, never the whole text: people type their password into the login box.
     */
    private function mask(string $typed): string
    {
        $length = mb_strlen($typed);

        return mb_substr($typed, 0, min(3, $length - 1)).'…('.$length.')';
    }

    /** Per shop, login and address. Lower-cased and unaccented, as the database compares usernames. */
    private function throttleKey(string $login, string $ip): string
    {
        return 'login:'.tenant()->getTenantKey().'|'.Str::transliterate(Str::lower($login)).'|'.$ip;
    }
}
