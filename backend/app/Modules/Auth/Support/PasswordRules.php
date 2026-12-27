<?php

declare(strict_types=1);

namespace App\Modules\Auth\Support;

use App\Modules\Auth\Models\User;
use Closure;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

/**
 * What a new password must be, whoever sets it: at least 8 characters (`min`), and not the person's phone number in
 * any form nor their username (`password_like_login`). Changing one's own also refuses the current one (`different`).
 */
final class PasswordRules
{
    public const MIN = 8;

    /**
     * For a password chosen for this person.
     *
     * @param  list<string>  $extra  rules checked after the length, before comparing with the person (e.g. `confirmed`)
     * @return list<mixed>
     */
    public static function for(User $user, array $extra = []): array
    {
        return [
            'required', 'string', 'min:'.self::MIN, 'max:255',
            ...$extra,
            static function (string $attribute, mixed $value, Closure $fail) use ($user): void {
                if (is_string($value) && self::resemblesLogin($value, $user)) {
                    $fail('password_like_login');
                }
            },
        ];
    }

    /** Refuses the password the person has now. */
    public static function notCurrent(User $user): Closure
    {
        return static function (string $attribute, mixed $value, Closure $fail) use ($user): void {
            if (is_string($value) && Hash::check($value, $user->password)) {
                $fail('different');
            }
        };
    }

    public static function resemblesLogin(string $password, User $user): bool
    {
        $typed = Str::lower(Str::trim($password));

        return ($user->phone !== null && PhoneNumber::normalise($typed) === $user->phone)
            || ($user->username !== null && $typed === Str::lower($user->username));
    }
}
