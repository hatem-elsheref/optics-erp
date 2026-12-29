<?php

declare(strict_types=1);

namespace App\Modules\Auth\Data;

/** Everything a role can be allowed to do, grouped the way the roles screen lists it. `*` grants all. */
final class Permissions
{
    public const ALL = '*';

    /** @var array<string, list<string>> */
    public const GROUPS = [
        'branches' => ['branches.manage', 'branches.all'],
        'staff' => ['users.manage', 'roles.manage'],
        'settings' => ['settings.manage'],
        'audit' => ['audit.view'],
        'reports' => ['reports.all_branches'],
        'customers' => ['customers.view', 'customers.manage', 'prescriptions.create', 'prescriptions.examine'],
        'inventory' => ['products.view', 'products.manage', 'stock.adjust', 'costs.view', 'stock.transfer'],
        'suppliers' => ['suppliers.view', 'suppliers.manage', 'purchases.manage', 'supplier_payments.create'],
        'sales' => [
            'sales.create', 'sales.discount', 'sales.discount_unlimited', 'sales.price_override', 'sales.return',
            'sales.defer_balance',
        ],
        'cash' => ['cash.operate', 'cash.view_all'],
    ];

    /** @return list<string> */
    public static function all(): array
    {
        return array_merge(...array_values(self::GROUPS));
    }

    /**
     * The roles a new shop starts with. The owner role is fixed; the others can be changed or removed.
     *
     * @return list<array{slug: string, name: string, system: bool, permissions: list<string>}>
     */
    public static function starterRoles(): array
    {
        return [
            ['slug' => 'owner', 'name' => 'المدير', 'system' => true, 'permissions' => [self::ALL]],
            [
                'slug' => 'optometrist', 'name' => 'أخصائي بصريات', 'system' => false,
                'permissions' => [
                    'customers.view', 'customers.manage', 'prescriptions.create', 'prescriptions.examine', 'products.view',
                ],
            ],
            [
                'slug' => 'cashier', 'name' => 'كاشير', 'system' => false,
                'permissions' => [
                    'customers.view', 'customers.manage', 'prescriptions.create', 'products.view', 'sales.create',
                    'sales.discount', 'cash.operate',
                ],
            ],
            [
                'slug' => 'storekeeper', 'name' => 'أمين مخزن', 'system' => false,
                // Receives and returns goods; paying suppliers stays with the owner unless granted.
                'permissions' => [
                    'customers.view',
                    ...self::GROUPS['inventory'],
                    ...array_values(array_diff(self::GROUPS['suppliers'], ['supplier_payments.create'])),
                ],
            ],
            [
                'slug' => 'lab_technician', 'name' => 'فني معمل', 'system' => false,
                'permissions' => ['customers.view', 'products.view'],
            ],
        ];
    }

    /**
     * The final list: the role's, plus `$grant`, minus `$deny`, in the order the screen lists them.
     * `*` in the role means every permission; names not in the catalogue are dropped.
     *
     * @param  list<string>  $fromRole
     * @param  list<string>  $grant
     * @param  list<string>  $deny
     * @return list<string>
     */
    public static function effective(array $fromRole, array $grant, array $deny): array
    {
        if (in_array(self::ALL, $fromRole, true)) {
            $fromRole = self::all();
        }

        $wanted = array_merge($fromRole, $grant);

        return array_values(array_filter(
            self::all(),
            static fn (string $permission): bool => in_array($permission, $wanted, true) && ! in_array($permission, $deny, true),
        ));
    }
}
