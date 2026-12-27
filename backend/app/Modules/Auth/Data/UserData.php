<?php

declare(strict_types=1);

namespace App\Modules\Auth\Data;

/** A staff member as their form sends them. */
final readonly class UserData
{
    /**
     * @param  string|null  $phone  E.164
     * @param  string|null  $password  only for someone new; changing it later is its own request
     * @param  list<string>  $branchIds
     * @param  list<string>  $permissionsGrant  names from the catalogue, never `*`
     * @param  list<string>  $permissionsDeny
     */
    public function __construct(
        public string $name,
        public ?string $phone,
        public ?string $username,
        public ?string $password,
        public string $roleId,
        public array $branchIds,
        public array $permissionsGrant,
        public array $permissionsDeny,
    ) {}
}
