<?php

declare(strict_types=1);

namespace App\Modules\Auth\Support;

use Closure;

/** What a person's fields may look like, wherever they come from: the API or the platform CLI. */
final class UserRules
{
    /** @return list<string> */
    public static function name(): array
    {
        return ['required', 'string', 'max:255'];
    }

    /**
     * Check it normalised (PhoneNumber::normalise), as it is stored.
     *
     * @return list<mixed>
     */
    public static function phone(): array
    {
        return [
            'bail', 'string',
            static function (string $attribute, mixed $value, Closure $fail): void {
                if (PhoneNumber::normalise($value) === null) {
                    $fail('phone_invalid');
                }
            },
        ];
    }

    /**
     * Signing in tells a username from a phone number by shape, so it never has a phone number's.
     *
     * @return list<mixed>
     */
    public static function username(): array
    {
        return [
            'bail', 'string', 'max:64',
            static function (string $attribute, mixed $value, Closure $fail): void {
                if (PhoneNumber::normalise($value) !== null) {
                    $fail('username_phone_like');
                }
            },
        ];
    }
}
