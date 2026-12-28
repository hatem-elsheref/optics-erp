<?php

declare(strict_types=1);

use App\Modules\Auth\Models\Role;
use App\Modules\Auth\Models\User;
use App\Modules\Branches\Models\Branch;
use App\Modules\Customers\Models\Customer;
use App\Modules\Prescriptions\Models\Prescription;
use App\Modules\Prescriptions\Models\PrescriptionAttachment;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Testing\TestResponse;

beforeEach(function () {
    $this->travelTo(CarbonImmutable::parse('2026-12-28 10:00:00', 'UTC'));
    $this->branch = Branch::factory()->create(['code' => 'HIST']);
    $this->customer = Customer::factory()->create();
    $this->viewer = User::factory()->create([
        'name' => 'Viewer', 'role_id' => Role::factory()->create(['permissions' => ['customers.view']])->id,
    ]);
    $this->actingAs($this->viewer, 'sanctum');
});

/**
 * A stored prescription with the lines given (each: eye, kind, sph, …), written directly.
 *
 * @param  list<array<string, mixed>>  $lines
 * @param  array<string, mixed>  $attributes
 */
function histRx(array $lines = [], array $attributes = [], ?Customer $customer = null): Prescription
{
    static $n = 0;
    $prescription = new Prescription([
        'source' => 'external', 'doctor_name' => 'Dr. Out', 'examined_on' => '2026-12-01', 'purpose' => ['distance', 'near'],
        'recall_months' => 12, ...$attributes,
    ]);
    $prescription->customer_id = ($customer ?? test()->customer)->id;
    $prescription->branch_id = test()->branch->id;
    $prescription->recorded_by = test()->viewer->id;
    $prescription->number = 'RX-HIST-2026-'.str_pad((string) ++$n, 6, '0', STR_PAD_LEFT);
    $prescription->save();

    foreach ($lines === [] ? [['eye' => 'od', 'kind' => 'spectacle', 'sph' => '-1.00']] : $lines as $line) {
        $prescription->lines()->create($line);
    }

    return $prescription;
}

function histList(string $query = ''): TestResponse
{
    return test()->getJson(test()->tenantUrl('/api/customers/'.test()->customer->id.'/prescriptions'.$query));
}

function histCompare(string $a, string $b): TestResponse
{
    return test()->getJson(test()->tenantUrl("/api/prescriptions/compare?a={$a}&b={$b}"));
}

it('lists a customer\'s prescriptions newest exam first, paged, with lines, correction and attachment count', function () {
    $old = histRx(attributes: ['examined_on' => '2025-03-01']);
    $newer = histRx(attributes: ['examined_on' => '2026-11-01']);
    $this->travel(1)->minutes();
    $sameDayLater = histRx(
        [
            ['eye' => 'od', 'kind' => 'spectacle', 'sph' => '-2.25', 'cyl' => '-0.50', 'axis' => 90],
            ['eye' => 'os', 'kind' => 'spectacle', 'sph' => '0.00'],
        ],
        ['examined_on' => '2026-11-01', 'corrects_id' => $newer->id],
    );
    histRx(customer: Customer::factory()->create());
    foreach ([null, null, now()] as $removedAt) {
        $attachment = new PrescriptionAttachment;
        $attachment->forceFill([
            'customer_id' => $this->customer->id, 'prescription_id' => $newer->id, 'path' => 'attachments/x.jpg',
            'original_name' => 'x.jpg', 'mime' => 'image/jpeg', 'size' => 1, 'uploaded_by' => $this->viewer->id,
            'removed_at' => $removedAt,
        ])->save();
    }

    $response = histList()->assertOk();

    expect(array_column($response->json('data'), 'id'))->toBe([$sameDayLater->id, $newer->id, $old->id])
        ->and($response->json('meta.total'))->toBe(3)
        ->and($response->json('data.0'))->toMatchArray([
            'number' => $sameDayLater->number, 'source' => 'external', 'examiner' => null, 'doctor_name' => 'Dr. Out',
            'examined_on' => '2026-11-01', 'purpose' => ['distance', 'near'], 'corrects_id' => $newer->id,
            'corrected_by' => null, 'attachments_count' => 0,
        ])
        ->and($response->json('data.0.lines.0'))->toMatchArray(['eye' => 'od', 'sph' => '-2.25', 'cyl' => '-0.50', 'axis' => 90])
        ->and($response->json('data.1.corrected_by'))->toBe($sameDayLater->id)
        ->and($response->json('data.1.attachments_count'))->toBe(2);

    histList('?per_page=10&page=2')->assertOk()->assertJsonCount(0, 'data')->assertJsonPath('meta.from', null);
    expect(histList('?per_page=7')->assertUnprocessable()->json('errors.per_page.0.code'))->toBe('in');
});

it('reads the history in a fixed number of queries', function () {
    foreach (range(1, 6) as $i) {
        histRx(attributes: ['examined_on' => "2026-0{$i}-01"]);
    }

    // Warmed up: the signed-in person is read once.
    histList()->assertOk();
    DB::enableQueryLog();
    histList()->assertOk()->assertJsonCount(6, 'data');
    $many = count(DB::getQueryLog());
    histRx(attributes: ['examined_on' => '2026-09-01']);
    DB::flushQueryLog();
    histList()->assertOk()->assertJsonCount(7, 'data');

    expect(count(DB::getQueryLog()))->toBe($many);
});

it('needs customers.view for the history and compare', function () {
    $a = histRx();
    $role = Role::factory()->create(['permissions' => ['prescriptions.create']]);
    $this->actingAs(User::factory()->create(['role_id' => $role->id]), 'sanctum');

    histList()->assertForbidden();
    histCompare($a->id, histRx()->id)->assertForbidden();
});

it('compares two prescriptions of a customer value by value, as fixed-decimal deltas from a to b', function () {
    $a = histRx([
        ['eye' => 'od', 'kind' => 'spectacle', 'sph' => '-1.00', 'cyl' => '-0.50', 'axis' => 170, 'add' => '1.00'],
        ['eye' => 'os', 'kind' => 'spectacle', 'sph' => '-0.75'],
    ], ['examined_on' => '2025-12-01']);
    $b = histRx([
        ['eye' => 'od', 'kind' => 'spectacle', 'sph' => '-2.25', 'cyl' => '-0.75', 'axis' => 10, 'add' => '1.50'],
        ['eye' => 'os', 'kind' => 'spectacle', 'sph' => '-0.75', 'cyl' => '-0.25', 'axis' => 90],
        ['eye' => 'od', 'kind' => 'contact', 'sph' => '-2.00'],
    ], ['examined_on' => '2026-12-01', 'purpose' => ['distance', 'near', 'contact']]);

    $response = histCompare($a->id, $b->id)->assertOk();

    expect($response->json('data.a.id'))->toBe($a->id)
        ->and($response->json('data.b.id'))->toBe($b->id)
        ->and($response->json('data.b.lines'))->toHaveCount(3)
        ->and($response->json('data.deltas'))->toBe([
            'od' => [
                // 170° to 10° is 20° round the clock, not -160°.
                'spectacle' => ['sph' => '-1.25', 'cyl' => '-0.25', 'axis' => '20', 'add' => '0.50'],
                'contact' => ['sph' => null, 'cyl' => null, 'axis' => null, 'add' => null],
            ],
            'os' => [
                'spectacle' => ['sph' => '0.00', 'cyl' => null, 'axis' => null, 'add' => null],
                'contact' => ['sph' => null, 'cyl' => null, 'axis' => null, 'add' => null],
            ],
        ]);

    // The other way round.
    expect(histCompare($b->id, $a->id)->json('data.deltas.od.spectacle'))
        ->toBe(['sph' => '1.25', 'cyl' => '0.25', 'axis' => '-20', 'add' => '-0.50']);
});

it('compares only two different prescriptions of the same customer', function () {
    $a = histRx();
    $theirs = histRx(customer: Customer::factory()->create());

    expect(histCompare($a->id, $theirs->id)->assertUnprocessable()->json('errors.b.0.code'))->toBe('different_customers')
        ->and(histCompare($a->id, $a->id)->assertUnprocessable()->json('errors.b.0.code'))->toBe('different')
        ->and(histCompare($a->id, (string) str()->ulid())->assertUnprocessable()->json('errors.b.0.code'))->toBe('exists')
        ->and($this->getJson($this->tenantUrl('/api/prescriptions/compare'))->assertUnprocessable()->json('errors.a.0.code'))
        ->toBe('required');
});

it('shows one prescription with its customer, lines, correction and standing attachments', function () {
    $original = histRx([['eye' => 'od', 'kind' => 'spectacle', 'sph' => '-2.25', 'cyl' => '-0.50', 'axis' => 90]]);
    $correction = histRx(attributes: ['corrects_id' => $original->id]);
    $attachments = [];
    foreach ([null, now()] as $removedAt) {
        $attachment = new PrescriptionAttachment;
        $attachment->forceFill([
            'customer_id' => $this->customer->id, 'prescription_id' => $original->id, 'path' => 'attachments/secret-path.jpg',
            'original_name' => 'rx.jpg', 'mime' => 'image/jpeg', 'size' => 3, 'uploaded_by' => $this->viewer->id,
            'removed_at' => $removedAt,
        ])->save();
        $attachments[] = $attachment;
    }

    $response = $this->getJson($this->tenantUrl("/api/prescriptions/{$original->id}"))->assertOk()
        ->assertJsonPath('data.id', $original->id)
        ->assertJsonPath('data.customer', ['id' => $this->customer->id, 'code' => $this->customer->code, 'name' => $this->customer->name])
        ->assertJsonPath('data.recorded_by', ['id' => $this->viewer->id, 'name' => 'Viewer'])
        ->assertJsonPath('data.examiner', null)
        ->assertJsonPath('data.corrects_id', null)
        ->assertJsonPath('data.corrects', null)
        ->assertJsonPath('data.corrected_by', ['id' => $correction->id, 'number' => $correction->number])
        ->assertJsonPath('data.lines.0.sph', '-2.25')
        ->assertJsonPath('data.lines.0.cyl', '-0.50')
        ->assertJsonCount(1, 'data.attachments')
        ->assertJsonPath('data.attachments.0', [
            'id' => $attachments[0]->id, 'customer_id' => $this->customer->id, 'prescription_id' => $original->id,
            'pending' => false, 'original_name' => 'rx.jpg', 'mime' => 'image/jpeg', 'size' => 3,
            'uploaded_by' => ['id' => $this->viewer->id, 'name' => 'Viewer'], 'created_at' => '2026-12-28T10:00:00+00:00',
        ]);

    expect($response->getContent())->not->toContain('secret-path');
    $this->getJson($this->tenantUrl("/api/prescriptions/{$correction->id}"))->assertOk()->assertJsonPath('data.corrects_id', $original->id)
        ->assertJsonPath('data.corrects', ['id' => $original->id, 'number' => $original->number]);
    $this->getJson($this->tenantUrl('/api/prescriptions/'.str()->ulid()))->assertNotFound();

    $role = Role::factory()->create(['permissions' => ['prescriptions.create']]);
    $this->actingAs(User::factory()->create(['role_id' => $role->id]), 'sanctum');
    $this->getJson($this->tenantUrl("/api/prescriptions/{$original->id}"))->assertForbidden();
});
