<?php

declare(strict_types=1);

namespace App\Modules\Auth\Requests\Concerns;

use App\Modules\Auth\Data\Permissions;
use App\Modules\Auth\Data\RoleData;
use Illuminate\Validation\Rule;

/** What a role may hold, the same for creating and replacing one. */
trait ValidatesRoleInput
{
    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:255'],
            // May be empty. `*` is the owner's alone, so it is not offered.
            'permissions' => ['present', 'array'],
            'permissions.*' => ['string', 'distinct', Rule::in(Permissions::all())],
        ];
    }

    /** The permissions in the order the screen lists them, so sending them in another order is not a change. */
    public function roleData(): RoleData
    {
        return new RoleData(
            $this->validated('name'),
            array_values(array_intersect(Permissions::all(), $this->validated('permissions'))),
        );
    }
}
