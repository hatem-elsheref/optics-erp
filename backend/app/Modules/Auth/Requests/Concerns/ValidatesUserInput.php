<?php

declare(strict_types=1);

namespace App\Modules\Auth\Requests\Concerns;

use App\Modules\Auth\Data\Permissions;
use App\Modules\Auth\Data\UserData;
use App\Modules\Auth\Models\Role;
use App\Modules\Auth\Models\User;
use App\Modules\Auth\Support\PhoneNumber;
use App\Modules\Branches\Models\Branch;
use Closure;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

/** What a staff member may hold, the same for creating and replacing one. */
trait ValidatesUserInput
{
    /** Phones are stored as E.164, so they are checked that way. */
    protected function prepareForValidation(): void
    {
        $phone = $this->input('phone');

        if (is_string($phone)) {
            $this->merge(['phone' => PhoneNumber::normalise($phone) ?? $phone]);
        }
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        $user = $this->route('user');

        return [
            'name' => ['required', 'string', 'max:255'],
            'phone' => [
                'nullable', 'bail', 'string',
                static function (string $attribute, mixed $value, Closure $fail): void {
                    if (PhoneNumber::normalise($value) === null) {
                        $fail('phone_invalid');
                    }
                },
                Rule::unique(User::class, 'phone')->ignore($user),
            ],
            'username' => [
                'nullable', 'bail', 'string', 'max:64',
                // Signing in tells the two apart by shape, so a username never has a phone number's.
                static function (string $attribute, mixed $value, Closure $fail): void {
                    if (PhoneNumber::normalise($value) !== null) {
                        $fail('username_phone_like');
                    }
                },
                Rule::unique(User::class, 'username')->ignore($user),
            ],
            'role_id' => ['required', 'string', Rule::exists(Role::class, 'id')],
            // The three lists are always sent: leaving one out must not quietly lift a deny.
            'branch_ids' => ['present', 'array'],
            'branch_ids.*' => ['string', 'distinct:ignore_case', Rule::exists(Branch::class, 'id')],
            'permissions_grant' => ['present', 'array'],
            'permissions_grant.*' => ['string', 'distinct', Rule::in(Permissions::all())],
            'permissions_deny' => ['present', 'array'],
            'permissions_deny.*' => ['string', 'distinct', Rule::in(Permissions::all())],
        ];
    }

    /** @return list<Closure(Validator): void> */
    public function after(): array
    {
        return [
            function (Validator $validator): void {
                if ($this->input('phone') === null && $this->input('username') === null) {
                    $validator->errors()->add('phone', 'login_required');
                }
            },
        ];
    }

    public function userData(): UserData
    {
        return new UserData(
            $this->validated('name'),
            $this->validated('phone'),
            $this->validated('username'),
            $this->validated('password'),
            $this->validated('role_id'),
            array_values($this->validated('branch_ids')),
            $this->catalogueOrder($this->validated('permissions_grant')),
            $this->catalogueOrder($this->validated('permissions_deny')),
        );
    }

    /**
     * So that sending them in another order is not a change.
     *
     * @param  array<array-key, string>  $permissions
     * @return list<string>
     */
    private function catalogueOrder(array $permissions): array
    {
        return array_values(array_intersect(Permissions::all(), $permissions));
    }
}
