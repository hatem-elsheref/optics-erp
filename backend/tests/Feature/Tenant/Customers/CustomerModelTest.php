<?php

declare(strict_types=1);

use App\Modules\Auth\Data\Permissions;
use App\Modules\Auth\Models\Role;
use App\Modules\Customers\Enums\Gender;
use App\Modules\Customers\Enums\Relationship;
use App\Modules\Customers\Models\Customer;
use App\Modules\Customers\Models\Family;
use Carbon\CarbonImmutable;

it('creates a customer from the factory', function () {
    $customer = Customer::factory()->create(['gender' => Gender::Female, 'birth_date' => '1990-05-20'])->refresh();

    expect($customer->id)->toBeString()->toHaveLength(26)
        ->and($customer->gender)->toBe(Gender::Female)
        ->and($customer->birth_date)->toBeInstanceOf(CarbonImmutable::class)
        ->and($customer->created_at)->toBeInstanceOf(CarbonImmutable::class)
        ->and($customer->only(['family_id', 'relationship', 'archived_at', 'birth_date_estimated', 'whatsapp_opt_in']))
        ->toBe([
            'family_id' => null, 'relationship' => null, 'archived_at' => null,
            'birth_date_estimated' => false, 'whatsapp_opt_in' => false,
        ]);
});

it('fills the search and verification columns whenever the name or phone changes', function () {
    $customer = Customer::factory()->create(['name' => 'أَحمد  فاطمة', 'mobile' => '010 1234 5678']);

    expect($customer->refresh()->only(['name', 'name_search', 'mobile', 'mobile_search', 'mobile_verified']))->toBe([
        'name' => 'أَحمد  فاطمة',
        'name_search' => 'احمد فاطمه',
        'mobile' => '+201012345678',
        'mobile_search' => '1012345678',
        'mobile_verified' => true,
    ]);

    $customer->update(['name' => 'علي', 'mobile' => '+44 20 7946 0958']);

    expect($customer->refresh()->only(['name_search', 'mobile', 'mobile_search', 'mobile_verified']))->toBe([
        'name_search' => 'علي',
        'mobile' => '+442079460958',
        'mobile_search' => '442079460958',
        'mobile_verified' => false,
    ]);

    $customer->update(['mobile' => null]);

    expect($customer->refresh()->only(['mobile', 'mobile_search', 'mobile_verified']))
        ->toBe(['mobile' => null, 'mobile_search' => null, 'mobile_verified' => false]);
});

it('counts age in whole years on the Cairo date', function () {
    // 22:30 UTC on 14 June is already 15 June in Cairo.
    $this->travelTo(CarbonImmutable::parse('2027-06-14 22:30:00', 'UTC'));
    $age = fn (?string $born): ?int => Customer::factory()->make(['birth_date' => $born])->age();

    expect($age('2000-06-15'))->toBe(27)
        ->and($age('2000-06-16'))->toBe(26)
        ->and($age('2027-01-01'))->toBe(0)
        ->and($age(null))->toBeNull();
});

it('reaches a customer without a phone through the family holder', function () {
    $holder = Customer::factory()->create(['mobile' => '01012345678']);
    $family = Family::query()->create(['holder_customer_id' => $holder->id, 'name' => 'عائلة حسن']);
    $holder->update(['family_id' => $family->id, 'relationship' => Relationship::Holder]);
    $child = Customer::factory()->create(['mobile' => null, 'family_id' => $family->id, 'relationship' => Relationship::Child]);

    expect($child->refresh()->contactPhone())->toBe('+201012345678')
        ->and($child->relationship)->toBe(Relationship::Child)
        ->and($child->family?->holder?->is($holder))->toBeTrue()
        ->and($family->members()->pluck('id')->all())->toEqualCanonicalizing([$holder->id, $child->id]);

    $child->update(['mobile' => '01112345678']);

    expect($child->contactPhone())->toBe('+201112345678')
        ->and(Customer::factory()->create(['mobile' => null])->contactPhone())->toBeNull();
});

it('leaves archived customers out of the active scope', function () {
    $kept = Customer::factory()->create();
    Customer::factory()->create(['archived_at' => now()]);

    expect(Customer::query()->active()->pluck('id')->all())->toBe([$kept->id]);
});

it('gives new shops customer permissions by role', function () {
    $held = fn (string $slug): array => Role::query()->where('slug', $slug)->firstOrFail()->permissions;

    expect(Permissions::all())->toContain('customers.view', 'customers.manage', 'prescriptions.create', 'prescriptions.examine')
        ->and($held('optometrist'))
        ->toBe(['customers.view', 'customers.manage', 'prescriptions.create', 'prescriptions.examine', 'products.view'])
        ->and($held('cashier'))->toBe([
            'customers.view', 'customers.manage', 'prescriptions.create', 'products.view', 'sales.create', 'sales.discount',
            'cash.operate',
        ])
        ->and($held('storekeeper'))->toBe([
            'customers.view', ...Permissions::GROUPS['inventory'], 'suppliers.view', 'suppliers.manage', 'purchases.manage',
        ])
        ->and($held('lab_technician'))->toBe(['customers.view', 'products.view']);
});
