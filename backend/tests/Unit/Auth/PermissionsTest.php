<?php

declare(strict_types=1);

use App\Modules\Auth\Data\Permissions;

it('combines role, grant and deny', function () {
    $effective = Permissions::effective(
        ['audit.view', 'users.manage'],
        ['settings.manage', 'audit.view', 'no.such.permission'],
        ['users.manage'],
    );

    // Catalogue order, each once, unknown names dropped, deny wins.
    expect($effective)->toBe(['settings.manage', 'audit.view'])
        ->and(Permissions::effective([], ['audit.view'], ['audit.view']))->toBe([]);
});

it('expands * to every permission', function () {
    expect(Permissions::effective([Permissions::ALL], [], []))->toBe(Permissions::all())
        ->and(Permissions::effective([Permissions::ALL], [], ['audit.view']))->not->toContain('audit.view')
        ->and(Permissions::all())->toBe([
            'branches.manage', 'branches.all', 'users.manage', 'roles.manage',
            'settings.manage', 'audit.view', 'reports.all_branches',
            'customers.view', 'customers.manage', 'prescriptions.create', 'prescriptions.examine',
            'products.view', 'products.manage', 'stock.adjust', 'costs.view', 'stock.transfer',
            'suppliers.view', 'suppliers.manage', 'purchases.manage', 'supplier_payments.create',
            'sales.create', 'sales.discount', 'sales.discount_unlimited', 'sales.price_override', 'sales.return',
            'sales.defer_balance',
            'cash.operate', 'cash.view_all',
        ]);
});

it('lists starter roles with owner as system *', function () {
    $roles = Permissions::starterRoles();

    expect(array_column($roles, 'name', 'slug'))->toBe([
        'owner' => 'المدير',
        'optometrist' => 'أخصائي بصريات',
        'cashier' => 'كاشير',
        'storekeeper' => 'أمين مخزن',
        'lab_technician' => 'فني معمل',
    ])
        ->and($roles[0])->toMatchArray(['system' => true, 'permissions' => [Permissions::ALL]]);

    expect(array_column($roles, 'permissions', 'slug'))->toMatchArray([
        'optometrist' => ['customers.view', 'customers.manage', 'prescriptions.create', 'prescriptions.examine', 'products.view'],
        'cashier' => [
            'customers.view', 'customers.manage', 'prescriptions.create', 'products.view', 'sales.create', 'sales.discount',
            'cash.operate',
        ],
        'storekeeper' => [
            'customers.view', 'products.view', 'products.manage', 'stock.adjust', 'costs.view', 'stock.transfer',
            'suppliers.view', 'suppliers.manage', 'purchases.manage',
        ],
        'lab_technician' => ['customers.view', 'products.view'],
    ]);

    foreach (array_slice($roles, 1) as $role) {
        expect($role['system'])->toBeFalse();
    }
});
