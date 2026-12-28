<?php

declare(strict_types=1);

use App\Modules\Audit\Models\AuditEvent;
use App\Modules\Auth\Models\Role;
use App\Modules\Auth\Models\User;
use App\Modules\Branches\Models\Branch;
use App\Modules\Customers\Enums\Relationship;
use App\Modules\Customers\Models\Customer;
use App\Modules\Customers\Models\Family;
use Carbon\CarbonImmutable;
use Illuminate\Database\Events\QueryExecuted;
use Illuminate\Support\Facades\DB;
use Illuminate\Testing\TestResponse;

beforeEach(function () {
    $this->travelTo(CarbonImmutable::parse('2027-03-10 10:00:00', 'UTC'));
    $this->branch = Branch::factory()->create(['code' => 'MAADI', 'name' => 'المعادي']);
    $this->actingAs(familyClerk(), 'sanctum');
});

/**
 * Someone working in the test's branch.
 *
 * @param  list<string>  $permissions
 */
function familyClerk(array $permissions = ['customers.view', 'customers.manage']): User
{
    $user = User::factory()->create(['role_id' => Role::factory()->create(['permissions' => $permissions])->id]);
    $user->branches()->attach(test()->branch->id);

    return $user;
}

/** @param  array<string, mixed>  $data */
function familyWrite(string $method, string $path, array $data = []): TestResponse
{
    return test()->withHeader('X-Branch-Id', test()->branch->id)->json($method, test()->tenantUrl('/api'.$path), $data);
}

/** @param  array<string, mixed>  $data */
function familyAdd(string $customerId, array $data): TestResponse
{
    return familyWrite('POST', "/customers/{$customerId}/family-members", $data);
}

/**
 * A family: its holder first, then the other members as given.
 *
 * @param  array<string, mixed>  $holder
 * @param  list<array<string, mixed>>  $others
 */
function familyOf(array $holder = [], array $others = [['name' => 'Laila', 'mobile' => null]]): Family
{
    $holder = Customer::factory()->create(['name' => 'Hassan', 'mobile' => '01011112222', ...$holder]);
    $family = Family::query()->create(['holder_customer_id' => $holder->id, 'name' => 'Hassan family']);
    $holder->update(['family_id' => $family->id, 'relationship' => Relationship::Holder]);

    foreach ($others as $other) {
        Customer::factory()->create(['family_id' => $family->id, 'relationship' => Relationship::Child, ...$other]);
    }

    return $family;
}

function familyMember(Family $family, string $name): Customer
{
    return $family->members()->where('name', $name)->sole();
}

describe('adding a new member', function () {
    it('makes a family with the customer as holder, and a child without a phone joins it', function () {
        $hassan = Customer::factory()->create(['name' => 'Hassan', 'mobile' => '01011112222']);

        $response = familyAdd($hassan->id, [
            'name' => 'Laila', 'relationship' => 'child', 'gender' => 'female', 'age' => 7,
        ])->assertCreated();

        $family = Family::query()->sole();
        $laila = Customer::query()->where('name', 'Laila')->sole();
        expect($family->holder_customer_id)->toBe($hassan->id)
            ->and($hassan->refresh()->family_id)->toBe($family->id)
            ->and($hassan->relationship)->toBe(Relationship::Holder)
            ->and($laila->family_id)->toBe($family->id)
            ->and($laila->relationship)->toBe(Relationship::Child)
            ->and($laila->mobile)->toBeNull()
            ->and($laila->birth_date->toDateString())->toBe('2020-01-01')
            ->and($laila->birth_date_estimated)->toBeTrue()
            ->and($laila->created_branch_id)->toBe($this->branch->id)
            ->and($laila->code)->toBe('C-2027-000001');

        $response->assertJsonPath('data.id', $hassan->id)
            ->assertJsonPath('meta.member_id', $laila->id)
            ->assertJsonPath('data.family.id', $family->id)
            ->assertJsonPath('data.family.holder_id', $hassan->id)
            ->assertJsonPath('data.family.members.*.name', ['Hassan', 'Laila']);

        expect(AuditEvent::query()->where('event', 'customer.created')->sole()->subject_id)->toBe($laila->id);
        $added = AuditEvent::query()->where('event', 'family.member_added')->sole();
        expect($added->subject_type)->toBe('family')
            ->and($added->subject_id)->toBe($family->id)
            ->and($added->branch_id)->toBe($this->branch->id)
            ->and($added->data)->toMatchArray(['customer_id' => $laila->id, 'name' => 'Laila', 'relationship' => 'child']);
    });

    it('adds to the family the customer is already in, whoever holds it', function () {
        $family = familyOf();
        $laila = familyMember($family, 'Laila');

        familyAdd($laila->id, ['name' => 'Omar', 'relationship' => 'child'])
            ->assertCreated()
            ->assertJsonPath('data.family.holder_id', $family->holder_customer_id)
            ->assertJsonPath('data.family.members.*.name', ['Hassan', 'Laila', 'Omar']);

        expect(Family::query()->count())->toBe(1);
    });

    it('takes a new member without a phone only when the holder has one', function () {
        $family = familyOf();
        DB::table('customers')->where('id', $family->holder_customer_id)->update(['mobile' => null, 'mobile_search' => null]);

        familyAdd($family->holder_customer_id, ['name' => 'Omar', 'relationship' => 'child'])
            ->assertUnprocessable()->assertJsonPath('errors.mobile.0.code', 'contact_required');

        expect(Customer::query()->count())->toBe(2)
            ->and(DB::table('document_sequences')->where('type', 'customer')->value('next_number'))->toBeNull();
    });

    it('accepts a new member with their own phone', function () {
        $family = familyOf();

        familyAdd($family->holder_customer_id, [
            'name' => 'Mona', 'relationship' => 'spouse', 'mobile' => '0122 333 4444',
        ])->assertCreated();

        expect(familyMember($family, 'Mona')->mobile)->toBe('+201223334444');
    });

    it('refuses to make a family around a customer without a phone', function () {
        $loner = Customer::factory()->create(['mobile' => null]);

        familyAdd($loner->id, ['name' => 'Omar', 'relationship' => 'child', 'mobile' => '01012345678'])
            ->assertUnprocessable()->assertJsonPath('errors.customer.0.code', 'holder_needs_phone');

        expect(Family::query()->count())->toBe(0)
            ->and(Customer::query()->count())->toBe(1)
            ->and(DB::table('document_sequences')->where('type', 'customer')->value('next_number'))->toBeNull();
    });

    it('validates the new member like any customer, and needs a relationship other than holder', function (
        array $input,
        string $field,
        string $code,
    ) {
        $hassan = Customer::factory()->create(['mobile' => '01011112222']);

        familyAdd($hassan->id, $input)
            ->assertUnprocessable()->assertJsonPath("errors.{$field}.0.code", $code);

        expect(Customer::query()->count())->toBe(1)->and(Family::query()->count())->toBe(0);
    })->with([
        'no name' => [['relationship' => 'child'], 'name', 'required'],
        'no relationship' => [['name' => 'Omar'], 'relationship', 'required'],
        'holder' => [['name' => 'Omar', 'relationship' => 'holder'], 'relationship', 'in'],
        'bad phone' => [['name' => 'Omar', 'relationship' => 'child', 'mobile' => '12'], 'mobile', 'phone_invalid'],
        'age and date' => [['name' => 'Omar', 'relationship' => 'child', 'age' => 3, 'birth_date' => '2020-01-01'], 'age', 'prohibits'],
    ]);
});

describe('attaching an existing customer', function () {
    it('attaches a customer on their own, making the family', function () {
        $hassan = Customer::factory()->create(['name' => 'Hassan', 'mobile' => '01011112222']);
        $mona = Customer::factory()->create(['name' => 'Mona', 'mobile' => '01223334444']);

        familyAdd($hassan->id, ['customer_id' => $mona->id, 'relationship' => 'spouse'])
            ->assertCreated()
            ->assertJsonPath('meta.member_id', $mona->id)
            ->assertJsonPath('data.family.members.*.name', ['Hassan', 'Mona']);

        $family = Family::query()->sole();
        expect($mona->refresh()->family_id)->toBe($family->id)
            ->and($mona->relationship)->toBe(Relationship::Spouse)
            ->and(AuditEvent::query()->where('event', 'family.member_added')->sole()->data['customer_id'])->toBe($mona->id)
            ->and(AuditEvent::query()->where('event', 'customer.created')->count())->toBe(0);
    });

    it('refuses someone in another family unless told to move them', function () {
        $other = familyOf(
            ['name' => 'Karim', 'mobile' => '01055556666'],
            [['name' => 'Mona', 'mobile' => '01223334444'], ['name' => 'Ziad']],
        );
        $hassan = Customer::factory()->create(['name' => 'Hassan', 'mobile' => '01011112222']);
        $mona = familyMember($other, 'Mona');

        familyAdd($hassan->id, ['customer_id' => $mona->id, 'relationship' => 'spouse'])
            ->assertUnprocessable()
            ->assertJsonPath('errors.customer_id.0.code', 'already_in_family')
            ->assertJsonPath('errors.customer_id.0.params.family_id', $other->id);

        expect($mona->refresh()->family_id)->toBe($other->id)->and(Family::query()->count())->toBe(1);
    });

    it('moves someone from another family when told to, and records the move', function () {
        $other = familyOf(['name' => 'Karim', 'mobile' => '01055556666'], [['name' => 'Mona', 'mobile' => null], ['name' => 'Ziad']]);
        $hassan = Customer::factory()->create(['name' => 'Hassan', 'mobile' => '01011112222']);
        $mona = familyMember($other, 'Mona');

        familyAdd($hassan->id, ['customer_id' => $mona->id, 'relationship' => 'spouse', 'move' => true])
            ->assertCreated()
            ->assertJsonPath('meta.member_id', $mona->id);

        $family = Family::query()->whereKeyNot($other->id)->sole();
        expect($mona->refresh()->family_id)->toBe($family->id)
            ->and($mona->relationship)->toBe(Relationship::Spouse)
            ->and($other->members()->pluck('name')->sort()->values()->all())->toBe(['Karim', 'Ziad']);

        $moved = AuditEvent::query()->where('event', 'family.member_moved')->sole();
        expect($moved->subject_id)->toBe($family->id)
            ->and($moved->data)->toMatchArray(['customer_id' => $mona->id, 'from_family_id' => $other->id, 'dissolved' => false])
            ->and(AuditEvent::query()->where('event', 'family.member_added')->count())->toBe(0);
    });

    it('dissolves the family left with one member who has a phone', function () {
        $other = familyOf(['name' => 'Karim', 'mobile' => '01055556666'], [['name' => 'Mona', 'mobile' => null]]);
        $hassan = Customer::factory()->create(['name' => 'Hassan', 'mobile' => '01011112222']);
        $mona = familyMember($other, 'Mona');
        $karim = $other->holder;

        familyAdd($hassan->id, ['customer_id' => $mona->id, 'relationship' => 'child', 'move' => true])
            ->assertCreated();

        expect($karim->refresh()->family_id)->toBeNull()
            ->and($karim->relationship)->toBeNull()
            ->and(Family::query()->find($other->id))->toBeNull()
            ->and(AuditEvent::query()->where('event', 'family.member_moved')->sole()->data['dissolved'])->toBeTrue();
    });

    it('will not move someone when the one left behind has no phone', function () {
        // The holder lost their phone some other way (an old row): moving Mona would leave him unreachable.
        $other = familyOf(['name' => 'Karim', 'mobile' => '01055556666'], [['name' => 'Mona', 'mobile' => '01223334444']]);
        DB::table('customers')->where('id', $other->holder_customer_id)->update(['mobile' => null, 'mobile_search' => null]);
        $hassan = Customer::factory()->create(['name' => 'Hassan', 'mobile' => '01011112222']);
        $mona = familyMember($other, 'Mona');

        familyAdd($hassan->id, ['customer_id' => $mona->id, 'relationship' => 'spouse', 'move' => true])
            ->assertUnprocessable()->assertJsonPath('errors.customer_id.0.code', 'member_needs_mobile');

        expect($mona->refresh()->family_id)->toBe($other->id)
            ->and(Family::query()->count())->toBe(1)
            ->and($hassan->refresh()->family_id)->toBeNull();
    });

    it('will not move the holder of a family that has others', function () {
        $other = familyOf(['name' => 'Karim', 'mobile' => '01055556666']);
        $hassan = Customer::factory()->create(['name' => 'Hassan', 'mobile' => '01011112222']);

        familyAdd($hassan->id, ['customer_id' => $other->holder_customer_id, 'relationship' => 'sibling', 'move' => true])
            ->assertUnprocessable()->assertJsonPath('errors.customer_id.0.code', 'holder_change_required');

        expect(Family::query()->count())->toBe(1)->and($hassan->refresh()->family_id)->toBeNull();
    });

    it('refuses the customer themselves or someone already in this family', function () {
        $family = familyOf();
        $laila = familyMember($family, 'Laila');

        foreach ([$family->holder_customer_id, $laila->id] as $id) {
            familyAdd($family->holder_customer_id, ['customer_id' => $id, 'relationship' => 'child', 'move' => true])
                ->assertUnprocessable()->assertJsonPath('errors.customer_id.0.code', 'already_member');
        }
    });

    it('refuses an unknown customer', function () {
        $hassan = Customer::factory()->create(['mobile' => '01011112222']);

        familyAdd($hassan->id, ['customer_id' => '01HZZZZZZZZZZZZZZZZZZZZZZZ', 'relationship' => 'child'])
            ->assertUnprocessable()->assertJsonPath('errors.customer_id.0.code', 'exists');
    });
});

describe('archived customers', function () {
    it('adds no member to an archived customer', function () {
        $hassan = Customer::factory()->create(['mobile' => '01011112222', 'archived_at' => now()]);
        $mona = Customer::factory()->create(['mobile' => '01223334444']);

        familyAdd($hassan->id, ['name' => 'Omar', 'relationship' => 'child'])
            ->assertUnprocessable()->assertJsonPath('errors.customer.0.code', 'customer_archived');
        familyAdd($hassan->id, ['customer_id' => $mona->id, 'relationship' => 'spouse'])
            ->assertUnprocessable()->assertJsonPath('errors.customer.0.code', 'customer_archived');

        expect(Family::query()->count())->toBe(0)->and(Customer::query()->count())->toBe(2);
    });

    it('attaches no archived customer', function () {
        $hassan = Customer::factory()->create(['mobile' => '01011112222']);
        $mona = Customer::factory()->create(['mobile' => '01223334444', 'archived_at' => now()]);

        familyAdd($hassan->id, ['customer_id' => $mona->id, 'relationship' => 'spouse'])
            ->assertUnprocessable()->assertJsonPath('errors.customer_id.0.code', 'customer_archived');

        expect(Family::query()->count())->toBe(0)->and($mona->refresh()->family_id)->toBeNull();
    });
});

describe('a member who changes family while being attached', function () {
    /**
     * Each time the attach reads the member's family before its transaction, someone moves them to the next family
     * in turn, as a concurrent write would; at most $times times.
     *
     * @param  list<string>  $families
     */
    function familyMovesUnderfoot(string $memberId, array $families, int $times): object
    {
        $state = (object) ['moves' => 0];
        DB::listen(function (QueryExecuted $query) use ($memberId, $families, $times, $state): void {
            $read = str_starts_with($query->sql, 'select `family_id` from `customers`') && $query->bindings === [$memberId];

            if ($read && $state->moves < $times) {
                DB::table('customers')->where('id', $memberId)->update(['family_id' => $families[$state->moves % count($families)]]);
                $state->moves++;
            }
        });

        return $state;
    }

    it('starts again in a new transaction and moves them from where they are now', function () {
        $first = familyOf(
            ['name' => 'Karim', 'mobile' => '01055556666'],
            [['name' => 'Mona', 'mobile' => '01223334444'], ['name' => 'Ziad']],
        );
        $second = familyOf(
            ['name' => 'Sami', 'mobile' => '01066667777'],
            [['name' => 'Rana', 'mobile' => '01233334444'], ['name' => 'Tamer']],
        );
        $hassan = Customer::factory()->create(['name' => 'Hassan', 'mobile' => '01011112222']);
        $mona = familyMember($first, 'Mona');
        $state = familyMovesUnderfoot($mona->id, [$second->id], 1);

        familyAdd($hassan->id, ['customer_id' => $mona->id, 'relationship' => 'spouse', 'move' => true])->assertCreated();

        expect($state->moves)->toBe(1)
            ->and($mona->refresh()->family_id)->toBe($hassan->refresh()->family_id)
            ->and(AuditEvent::query()->where('event', 'family.member_moved')->sole()->data['from_family_id'])->toBe($second->id)
            ->and($first->members()->count())->toBe(2)
            ->and($second->members()->pluck('name')->sort()->values()->all())->toBe(['Rana', 'Sami', 'Tamer']);
    });

    it('gives up after three tries with 409 try_again, changing nothing', function () {
        $first = familyOf(
            ['name' => 'Karim', 'mobile' => '01055556666'],
            [['name' => 'Mona', 'mobile' => '01223334444'], ['name' => 'Ziad']],
        );
        $second = familyOf(['name' => 'Sami', 'mobile' => '01066667777'], [['name' => 'Rana', 'mobile' => '01233334444']]);
        $hassan = Customer::factory()->create(['name' => 'Hassan', 'mobile' => '01011112222']);
        $mona = familyMember($first, 'Mona');
        $state = familyMovesUnderfoot($mona->id, [$second->id, $first->id], 10);

        familyAdd($hassan->id, ['customer_id' => $mona->id, 'relationship' => 'spouse', 'move' => true])
            ->assertStatus(409)->assertJsonPath('errors.customer_id.0.code', 'try_again');

        expect($state->moves)->toBe(3)
            ->and($hassan->refresh()->family_id)->toBeNull()
            ->and(Family::query()->count())->toBe(2)
            ->and(AuditEvent::query()->where('event', 'like', 'family.%')->count())->toBe(0);
    });
});

describe('lock order', function () {
    /** @return list<string> the tables of the rows locked, in order */
    function familyLocks(callable $write): array
    {
        DB::connection('tenant')->flushQueryLog();
        DB::connection('tenant')->enableQueryLog();
        $write();
        DB::connection('tenant')->disableQueryLog();

        return collect(DB::connection('tenant')->getQueryLog())
            ->pluck('query')
            ->filter(fn (string $sql): bool => str_contains($sql, 'for update'))
            ->map(fn (string $sql): string => preg_match('/from [`"]?(\w+)/', $sql, $m) === 1 ? $m[1] : '?')
            ->values()->all();
    }

    it('locks customers before families in every family write', function (string $write) {
        $other = familyOf(
            ['name' => 'Karim', 'mobile' => '01055556666'],
            [['name' => 'Mona', 'mobile' => '01223334444'], ['name' => 'Ziad']],
        );
        $family = familyOf(others: [['name' => 'Nour', 'mobile' => '01222223333'], ['name' => 'Laila']]);
        $mona = familyMember($other, 'Mona');

        $locks = familyLocks(fn () => match ($write) {
            'move' => familyAdd($family->holder_customer_id, ['customer_id' => $mona->id, 'relationship' => 'spouse', 'move' => true])
                ->assertCreated(),
            'remove' => familyWrite('DELETE', "/families/{$other->id}/members/{$mona->id}")->assertOk(),
            'holder' => familyWrite('PATCH', "/families/{$family->id}", ['holder_id' => familyMember($family, 'Nour')->id])->assertOk(),
            'create' => familyAdd($family->holder_customer_id, ['name' => 'Omar', 'relationship' => 'child'])->assertCreated(),
        });

        $firstFamily = array_search('families', $locks, true);
        expect($firstFamily)->not->toBeFalse()
            ->and(array_slice($locks, 0, (int) $firstFamily))->each->toBe('customers')
            ->and(array_slice($locks, (int) $firstFamily))->not->toContain('customers');
    })->with(['move', 'remove', 'holder', 'create']);
});

it('says per member whether their mobile is a checked Egyptian one', function () {
    $family = familyOf(others: [['name' => 'Mona', 'mobile' => '+442079460958'], ['name' => 'Laila', 'mobile' => null]]);

    familyWrite('PATCH', "/families/{$family->id}", ['name' => 'Hassan family'])->assertOk()
        ->assertJsonPath('data.members.*.name', ['Hassan', 'Mona', 'Laila'])
        ->assertJsonPath('data.members.*.mobile_verified', [true, false, false]);
});

describe('removing a member', function () {
    it('takes out a member with a phone, the family staying', function () {
        $family = familyOf(others: [['name' => 'Mona', 'mobile' => '01223334444'], ['name' => 'Laila', 'mobile' => null]]);
        $mona = familyMember($family, 'Mona');

        familyWrite('DELETE', "/families/{$family->id}/members/{$mona->id}")->assertOk()
            ->assertJsonPath('data.id', $family->id)
            ->assertJsonPath('data.members.*.name', ['Hassan', 'Laila']);

        expect($mona->refresh()->family_id)->toBeNull()->and($mona->relationship)->toBeNull();
        $removed = AuditEvent::query()->where('event', 'family.member_removed')->sole();
        expect($removed->subject_id)->toBe($family->id)
            ->and($removed->data)->toMatchArray(['customer_id' => $mona->id, 'name' => 'Mona', 'dissolved' => false]);
    });

    it('dissolves a family of two, everyone on their own', function () {
        $family = familyOf(others: [['name' => 'Mona', 'mobile' => '01223334444']]);
        $mona = familyMember($family, 'Mona');
        $hassan = $family->holder;

        familyWrite('DELETE', "/families/{$family->id}/members/{$mona->id}")->assertOk()->assertJsonPath('data', null);

        expect($mona->refresh()->family_id)->toBeNull()
            ->and($hassan->refresh()->family_id)->toBeNull()
            ->and($hassan->relationship)->toBeNull()
            ->and(Family::query()->count())->toBe(0)
            ->and(AuditEvent::query()->where('event', 'family.member_removed')->sole()->data['dissolved'])->toBeTrue();
    });

    it('refuses to take out a member without a phone', function () {
        $family = familyOf();
        $laila = familyMember($family, 'Laila');

        familyWrite('DELETE', "/families/{$family->id}/members/{$laila->id}")
            ->assertUnprocessable()->assertJsonPath('errors.customer.0.code', 'member_needs_mobile');

        expect($laila->refresh()->family_id)->toBe($family->id);
    });

    it('refuses to take out the holder while others remain', function () {
        $family = familyOf(others: [['name' => 'Mona', 'mobile' => '01223334444']]);

        familyWrite('DELETE', "/families/{$family->id}/members/{$family->holder_customer_id}")
            ->assertUnprocessable()->assertJsonPath('errors.customer.0.code', 'holder_change_required');
    });

    it('refuses to leave one member without a phone on their own', function () {
        // The holder lost their phone some other way (an old row): the last one left would be unreachable.
        $family = familyOf(others: [['name' => 'Mona', 'mobile' => '01223334444']]);
        DB::table('customers')->where('id', $family->holder_customer_id)->update(['mobile' => null, 'mobile_search' => null]);
        $mona = familyMember($family, 'Mona');

        familyWrite('DELETE', "/families/{$family->id}/members/{$mona->id}")
            ->assertUnprocessable()->assertJsonPath('errors.customer.0.code', 'member_needs_mobile');

        expect(Family::query()->count())->toBe(1);
    });

    it('answers 404 for someone not in this family', function () {
        $family = familyOf();
        $stranger = Customer::factory()->create();

        familyWrite('DELETE', "/families/{$family->id}/members/{$stranger->id}")->assertNotFound();
    });
});

describe('changing the family', function () {
    it('makes another member with a phone holder, swapping their relationships', function (
        Relationship $was,
        ?Relationship $oldHolderBecomes,
    ) {
        $family = familyOf(others: [['name' => 'Mona', 'mobile' => '01223334444', 'relationship' => $was]]);
        $mona = familyMember($family, 'Mona');
        $hassan = $family->holder;

        familyWrite('PATCH', "/families/{$family->id}", ['holder_id' => $mona->id])->assertOk()
            ->assertJsonPath('data.holder_id', $mona->id);

        expect($family->refresh()->holder_customer_id)->toBe($mona->id)
            ->and($mona->refresh()->relationship)->toBe(Relationship::Holder)
            ->and($hassan->refresh()->relationship)->toBe($oldHolderBecomes);

        $changed = AuditEvent::query()->where('event', 'family.holder_changed')->sole();
        expect($changed->subject_id)->toBe($family->id)
            ->and($changed->data)->toMatchArray(['from' => $hassan->id, 'to' => $mona->id]);
    })->with([
        'spouse' => [Relationship::Spouse, Relationship::Spouse],
        'child' => [Relationship::Child, Relationship::Parent],
        'parent' => [Relationship::Parent, Relationship::Child],
        'sibling' => [Relationship::Sibling, Relationship::Sibling],
        'other' => [Relationship::Other, Relationship::Other],
    ]);

    it('renames the family', function () {
        $family = familyOf();

        familyWrite('PATCH', "/families/{$family->id}", ['name' => 'عائلة حسن'])->assertOk()->assertJsonPath('data.name', 'عائلة حسن');
        familyWrite('PATCH', "/families/{$family->id}", ['name' => 'عائلة حسن'])->assertOk();
        familyWrite('PATCH', "/families/{$family->id}", ['name' => null])->assertOk()->assertJsonPath('data.name', null);

        $renamed = AuditEvent::query()->where('event', 'family.renamed')->orderBy('id')->get();
        expect($renamed)->toHaveCount(2)
            ->and($renamed[0]->subject_id)->toBe($family->id)
            ->and($renamed[0]->data)->toEqual(['before' => 'Hassan family', 'after' => 'عائلة حسن'])
            ->and($renamed[1]->data)->toEqual(['before' => 'عائلة حسن', 'after' => null])
            ->and(AuditEvent::query()->where('event', 'family.holder_changed')->count())->toBe(0);
    });

    it('needs a holder with a phone', function () {
        $family = familyOf();

        familyWrite('PATCH', "/families/{$family->id}", ['holder_id' => familyMember($family, 'Laila')->id])
            ->assertUnprocessable()->assertJsonPath('errors.holder_id.0.code', 'holder_needs_phone');

        expect($family->refresh()->holder_customer_id)->toBe(familyMember($family, 'Hassan')->id);
    });

    it('needs the holder to be a member', function () {
        $family = familyOf();
        $stranger = Customer::factory()->create(['mobile' => '01223334444']);

        familyWrite('PATCH', "/families/{$family->id}", ['holder_id' => $stranger->id])
            ->assertUnprocessable()->assertJsonPath('errors.holder_id.0.code', 'not_member');
    });

    it('will not make an archived member holder', function () {
        $family = familyOf(others: [['name' => 'Mona', 'mobile' => '01223334444', 'archived_at' => now()]]);

        familyWrite('PATCH', "/families/{$family->id}", ['holder_id' => familyMember($family, 'Mona')->id])
            ->assertUnprocessable()->assertJsonPath('errors.holder_id.0.code', 'holder_archived');
    });

    it('records nothing when the holder stays the same', function () {
        $family = familyOf();

        familyWrite('PATCH', "/families/{$family->id}", ['holder_id' => $family->holder_customer_id])->assertOk();

        expect(AuditEvent::query()->where('event', 'family.holder_changed')->count())->toBe(0);
    });
});

it('keeps an archived member in the family list', function () {
    $family = familyOf(others: [['name' => 'Mona', 'mobile' => '01223334444', 'archived_at' => now()], ['name' => 'Laila']]);

    $response = familyWrite('PATCH', "/families/{$family->id}", ['name' => 'Hassan family'])->assertOk()
        ->assertJsonPath('data.members.*.name', ['Hassan', 'Mona', 'Laila']);

    expect($response->json('data.members.1.archived_at'))->not->toBeNull();
    $this->getJson($this->tenantUrl("/api/customers/{$family->holder_customer_id}"))->assertOk()
        ->assertJsonPath('data.family.members.*.name', ['Hassan', 'Mona', 'Laila']);
});

it('needs customers.manage and the branch header for family writes', function () {
    $family = familyOf(others: [['name' => 'Mona', 'mobile' => '01223334444']]);
    $mona = familyMember($family, 'Mona');
    $loner = Customer::factory()->create(['mobile' => '01099990000']);

    $this->postJson($this->tenantUrl("/api/customers/{$loner->id}/family-members"), ['name' => 'Omar', 'relationship' => 'child'])
        ->assertUnprocessable()->assertJsonPath('errors.branch.0.code', 'branch_required');

    $this->actingAs(familyClerk(['customers.view']), 'sanctum');
    familyAdd($loner->id, ['name' => 'Omar', 'relationship' => 'child'])->assertForbidden();
    familyWrite('PATCH', "/families/{$family->id}", ['name' => 'x'])->assertForbidden();
    familyWrite('DELETE', "/families/{$family->id}/members/{$mona->id}")->assertForbidden();

    expect(Customer::query()->count())->toBe(3)->and($mona->refresh()->family_id)->toBe($family->id);
});
