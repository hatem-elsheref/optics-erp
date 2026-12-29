<?php

declare(strict_types=1);

use App\Modules\Audit\Models\AuditEvent;
use App\Modules\Auth\Models\Role;
use App\Modules\Auth\Models\User;
use App\Modules\Branches\Models\Branch;
use App\Modules\Customers\Models\Customer;
use App\Modules\Prescriptions\Models\Prescription;
use App\Modules\Prescriptions\Models\PrescriptionLine;
use App\Modules\Prescriptions\Queries\LatestPrescription;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Testing\TestResponse;

beforeEach(function () {
    // 23:30 UTC on 31 December 2026 is already 1 January 2027 in Cairo.
    $this->travelTo(CarbonImmutable::parse('2026-12-31 23:30:00', 'UTC'));
    $this->branch = Branch::factory()->create(['code' => 'MAADI', 'name' => 'المعادي']);
    $this->examiner = rxUser(['prescriptions.examine'], name: 'Dr. Samir');
    $this->customer = Customer::factory()->create(['name' => 'أحمد حسن']);
});

/**
 * Someone working in the test's branch (or the one given).
 *
 * @param  list<string>  $permissions
 */
function rxUser(array $permissions = ['customers.view', 'prescriptions.create'], ?Branch $branch = null, string $name = 'Clerk'): User
{
    $user = User::factory()->create([
        'name' => $name,
        'role_id' => Role::factory()->create(['permissions' => $permissions])->id,
    ]);
    $user->branches()->attach(($branch ?? test()->branch)->id);

    return $user;
}

/**
 * A valid in-shop distance exam, with the top-level keys given replaced.
 *
 * @param  array<string, mixed>  $overrides
 * @return array<string, mixed>
 */
function rxBody(array $overrides = []): array
{
    return array_replace([
        'source' => 'in_shop',
        'examiner_id' => test()->examiner->id,
        'examined_on' => '2026-12-30',
        'purpose' => ['distance'],
        'lines' => [
            ['eye' => 'od', 'kind' => 'spectacle', 'sph' => -2.25, 'cyl' => -0.5, 'axis' => 180, 'va' => '6/6'],
            ['eye' => 'os', 'kind' => 'spectacle', 'sph' => '0.00'],
        ],
    ], $overrides);
}

/**
 * A right-eye spectacle line of SPH -1.00, with the fields given.
 *
 * @param  array<string, mixed>  $fields
 * @return array<string, mixed>
 */
function rxLine(array $fields = []): array
{
    return ['eye' => 'od', 'kind' => 'spectacle', 'sph' => '-1.00', ...$fields];
}

/** @param  array<string, mixed>  $body */
function rxRecord(array $body = [], ?Customer $customer = null, ?Branch $branch = null): TestResponse
{
    return test()->withHeader('X-Branch-Id', ($branch ?? test()->branch)->id)
        ->postJson(test()->tenantUrl('/api/customers/'.($customer ?? test()->customer)->id.'/prescriptions'), rxBody($body));
}

/** @param  array<string, mixed>  $body */
function rxCorrect(Prescription|string $prescription, array $body = []): TestResponse
{
    $id = $prescription instanceof Prescription ? $prescription->id : $prescription;

    return test()->withHeader('X-Branch-Id', test()->branch->id)
        ->postJson(test()->tenantUrl("/api/prescriptions/{$id}/correct"), rxBody($body));
}

/** The first error code for a field. */
function rxCode(TestResponse $response, string $field): ?string
{
    $response->assertUnprocessable();

    return $response->json('errors')[$field][0]['code'] ?? null;
}

it('records an in-shop exam, numbered per branch in the Cairo year, values as fixed-decimal strings', function () {
    $clerk = rxUser();
    $this->actingAs($clerk, 'sanctum');

    $response = rxRecord(['pd_binocular' => 63, 'notes' => 'first visit'])->assertCreated();

    $prescription = Prescription::query()->sole();
    $response->assertJsonPath('data.id', $prescription->id)
        ->assertJsonPath('data.number', 'RX-MAADI-2027-000001')
        ->assertJsonPath('data.customer_id', $this->customer->id)
        ->assertJsonPath('data.branch', ['id' => $this->branch->id, 'code' => 'MAADI', 'name' => 'المعادي'])
        ->assertJsonPath('data.source', 'in_shop')
        ->assertJsonPath('data.examiner', ['id' => $this->examiner->id, 'name' => 'Dr. Samir'])
        ->assertJsonPath('data.recorded_by', ['id' => $clerk->id, 'name' => 'Clerk'])
        ->assertJsonPath('data.doctor_name', null)
        ->assertJsonPath('data.examined_on', '2026-12-30')
        ->assertJsonPath('data.purpose', ['distance'])
        ->assertJsonPath('data.recall_months', 12)
        ->assertJsonPath('data.pd_binocular', '63.0')
        ->assertJsonPath('data.notes', 'first visit')
        ->assertJsonPath('data.corrects_id', null)
        ->assertJsonPath('data.corrected_by', null);

    expect($response->json('data.lines'))->toBe([
        [
            'id' => $prescription->lines->firstWhere('eye.value', 'od')->id,
            'eye' => 'od', 'kind' => 'spectacle', 'sph' => '-2.25', 'cyl' => '-0.50', 'axis' => 180,
            'add' => null, 'prism' => null, 'prism_base' => null, 'va' => '6/6', 'pd' => null, 'height' => null,
            'bc' => null, 'dia' => null, 'brand' => null,
        ],
        [
            'id' => $prescription->lines->firstWhere('eye.value', 'os')->id,
            'eye' => 'os', 'kind' => 'spectacle', 'sph' => '0.00', 'cyl' => null, 'axis' => null,
            'add' => null, 'prism' => null, 'prism_base' => null, 'va' => null, 'pd' => null, 'height' => null,
            'bc' => null, 'dia' => null, 'brand' => null,
        ],
    ])
        // Written out as strings in the JSON itself, never as floats.
        ->and($response->getContent())->toContain('"sph":"-2.25"')->toContain('"sph":"0.00"');

    expect($prescription->branch_id)->toBe($this->branch->id)
        ->and($prescription->recorded_by)->toBe($clerk->id)
        ->and($prescription->examiner_id)->toBe($this->examiner->id)
        ->and($this->customer->refresh()->next_exam_due_on?->toDateString())->toBe('2027-12-30');

    $event = AuditEvent::query()->where('event', 'prescription.created')->sole();
    expect($event->subject_type)->toBe('prescription')
        ->and($event->subject_id)->toBe($prescription->id)
        ->and($event->subject_label)->toBe('RX-MAADI-2027-000001')
        ->and($event->branch_id)->toBe($this->branch->id)
        ->and($event->data)->toMatchArray(['number' => 'RX-MAADI-2027-000001', 'customer_id' => $this->customer->id]);
});

it('numbers each branch on its own and counts on', function () {
    $zamalek = Branch::factory()->create(['code' => 'zam', 'name' => 'الزمالك']);
    $clerk = rxUser();
    $clerk->branches()->attach($zamalek->id);
    $this->actingAs($clerk, 'sanctum');
    $external = ['source' => 'external', 'examiner_id' => null, 'doctor_name' => 'د. منى'];

    rxRecord()->assertJsonPath('data.number', 'RX-MAADI-2027-000001');
    rxRecord($external, branch: $zamalek)->assertJsonPath('data.number', 'RX-ZAM-2027-000001');
    rxRecord()->assertJsonPath('data.number', 'RX-MAADI-2027-000002');
});

it('records an outside prescription: the doctor is needed, the issue date is the exam date when none is given', function () {
    $this->actingAs(rxUser(), 'sanctum');
    $external = ['source' => 'external', 'examiner_id' => null, 'examined_on' => null];

    expect(rxCode(rxRecord($external), 'doctor_name'))->toBe('required_if');

    rxRecord([...$external, 'doctor_name' => 'د. منى', 'clinic_name' => 'عيادة النور', 'issued_on' => '2026-11-15'])
        ->assertCreated()
        ->assertJsonPath('data.source', 'external')
        ->assertJsonPath('data.examiner', null)
        ->assertJsonPath('data.doctor_name', 'د. منى')
        ->assertJsonPath('data.clinic_name', 'عيادة النور')
        ->assertJsonPath('data.issued_on', '2026-11-15')
        ->assertJsonPath('data.examined_on', '2026-11-15');

    // Neither date: today in Cairo.
    rxRecord([...$external, 'doctor_name' => 'د. منى'])->assertCreated()->assertJsonPath('data.examined_on', '2027-01-01');
});

it('keeps each source to its own fields', function () {
    $this->actingAs(rxUser(), 'sanctum');

    expect(rxCode(rxRecord(['doctor_name' => 'د. منى']), 'doctor_name'))->toBe('prohibited_if')
        ->and(rxCode(rxRecord(['source' => 'external', 'doctor_name' => 'د. منى']), 'examiner_id'))->toBe('prohibited_if')
        ->and(rxCode(rxRecord(['source' => 'shop']), 'source'))->toBe('in');
});

it('needs an eligible examiner for an in-shop exam', function () {
    $this->actingAs(rxUser(), 'sanctum');
    $elsewhere = rxUser(['prescriptions.examine'], Branch::factory()->create());
    $inactive = rxUser(['prescriptions.examine']);
    $inactive->update(['is_active' => false]);
    $notAnExaminer = rxUser(['prescriptions.create']);
    $everywhere = User::factory()->create([
        'name' => 'Dr. Everywhere',
        'role_id' => Role::factory()->create(['permissions' => ['prescriptions.examine', 'branches.all']])->id,
    ]);

    expect(rxCode(rxRecord(['examiner_id' => null]), 'examiner_id'))->toBe('required_if');

    foreach ([$elsewhere, $inactive, $notAnExaminer] as $user) {
        expect(rxCode(rxRecord(['examiner_id' => $user->id]), 'examiner_id'))->toBe('examiner_not_eligible');
    }

    expect(rxCode(rxRecord(['examiner_id' => 'nobody']), 'examiner_id'))->toBe('examiner_not_eligible');
    rxRecord(['examiner_id' => $everywhere->id])->assertCreated();
    expect(Prescription::query()->count())->toBe(1)
        ->and(DB::table('document_sequences')->where('type', 'prescription')->value('next_number'))->toBe(2);
});

it('lists the examiners of the current branch', function () {
    $this->actingAs(rxUser(), 'sanctum');
    rxUser(['prescriptions.examine'], Branch::factory()->create(), 'Dr. Elsewhere');
    rxUser(['prescriptions.examine'], name: 'Dr. Inactive')->update(['is_active' => false]);
    $everywhere = User::factory()->create([
        'name' => 'Dr. Adel',
        'role_id' => Role::factory()->create(['permissions' => ['prescriptions.examine', 'branches.all']])->id,
    ]);
    $owner = User::factory()->owner()->create(['name' => 'Owner']);

    $this->withHeader('X-Branch-Id', $this->branch->id)->getJson($this->tenantUrl('/api/examiners'))
        ->assertOk()
        ->assertExactJson(['data' => [
            ['id' => $everywhere->id, 'name' => 'Dr. Adel'],
            ['id' => $this->examiner->id, 'name' => 'Dr. Samir'],
            ['id' => $owner->id, 'name' => 'Owner'],
        ]]);
});

it('refuses an exam date in the future, on the Cairo calendar', function () {
    $this->actingAs(rxUser(), 'sanctum');

    rxRecord(['examined_on' => '2027-01-01'])->assertCreated();
    expect(rxCode(rxRecord(['examined_on' => '2027-01-02']), 'examined_on'))->toBe('before_or_equal')
        ->and(rxCode(rxRecord(['source' => 'external', 'examiner_id' => null, 'doctor_name' => 'x', 'issued_on' => '2027-01-02']),
            'issued_on'))
        ->toBe('before_or_equal');
});

it('needs lines that fit the purpose', function (array $body, string $field, string $code) {
    $this->actingAs(rxUser(), 'sanctum');

    expect(rxCode(rxRecord($body), $field))->toBe($code)
        ->and(Prescription::query()->count())->toBe(0);
})->with([
    'no lines' => [['lines' => []], 'lines', 'lines_required'],
    'lines missing' => [['lines' => null], 'lines', 'lines_required'],
    'no purpose' => [['purpose' => []], 'purpose', 'required'],
    'unknown purpose' => [['purpose' => ['sports']], 'purpose.0', 'in'],
    'contact purpose without a contact line' => [['purpose' => ['distance', 'contact']], 'lines', 'contact_line_required'],
    'spectacle purpose with contact lines only' => [
        ['purpose' => ['distance'], 'lines' => [['eye' => 'od', 'kind' => 'contact', 'sph' => '-1.00']]],
        'lines', 'spectacle_line_required',
    ],
    'ADD for distance only' => [
        ['lines' => [['eye' => 'od', 'kind' => 'spectacle', 'sph' => '-1.00', 'add' => '1.50']]], 'lines.0.add', 'add_not_allowed',
    ],
    'both monocular and binocular PD' => [
        ['pd_binocular' => '62.0', 'lines' => [rxLine(['pd' => '31.0']), rxLine(['eye' => 'os', 'pd' => '31.0'])]],
        'pd_binocular', 'pd_conflict',
    ],
    'one monocular PD alone' => [['lines' => [rxLine(['pd' => '31.0']), rxLine(['eye' => 'os'])]], 'lines', 'pd_incomplete'],
    'a contact line without the contact purpose' => [
        ['lines' => [rxLine(), rxLine(['kind' => 'contact'])]], 'lines.1.kind', 'line_kind_mismatch',
    ],
    'a spectacle line with only the contact purpose' => [
        ['purpose' => ['contact'], 'lines' => [rxLine(['kind' => 'contact']), rxLine(['eye' => 'os'])]],
        'lines.1.kind', 'line_kind_mismatch',
    ],
    'an exam before the issue date' => [
        ['source' => 'external', 'examiner_id' => null, 'doctor_name' => 'x', 'issued_on' => '2026-12-20', 'examined_on' => '2026-12-19'],
        'examined_on', 'after_or_equal',
    ],
    'the same eye and kind twice' => [
        ['lines' => [['eye' => 'od', 'kind' => 'spectacle', 'sph' => '-1.00'], ['eye' => 'od', 'kind' => 'spectacle', 'sph' => '-1.25']]],
        'lines.1.eye', 'distinct',
    ],
    'unknown eye' => [['lines' => [['eye' => 'ou', 'kind' => 'spectacle', 'sph' => '-1.00']]], 'lines.0.eye', 'in'],
    'unknown kind' => [['lines' => [['eye' => 'od', 'kind' => 'glasses', 'sph' => '-1.00']]], 'lines.0.kind', 'in'],
    'SPH below the range' => [['lines' => [['eye' => 'od', 'kind' => 'spectacle', 'sph' => '-30.25']]], 'lines.0.sph', 'between'],
    'SPH off the step' => [['lines' => [['eye' => 'od', 'kind' => 'spectacle', 'sph' => '-2.10']]], 'lines.0.sph', 'multiple_of'],
    'SPH missing' => [['lines' => [['eye' => 'od', 'kind' => 'spectacle']]], 'lines.0.sph', 'required'],
    'AXIS without CYL' => [['lines' => [rxLine(['axis' => 90])]], 'lines.0.axis', 'prohibited_if'],
    'CYL without AXIS' => [['lines' => [rxLine(['cyl' => '-0.75'])]], 'lines.0.axis', 'required_with'],
    'CYL of zero' => [['lines' => [rxLine(['cyl' => '0.00', 'axis' => 90])]], 'lines.0.cyl', 'not_zero'],
    'BC on a spectacle line' => [['lines' => [rxLine(['bc' => '8.60'])]], 'lines.0.bc', 'prohibited'],
    'binocular PD off the step' => [['pd_binocular' => '62.2'], 'pd_binocular', 'multiple_of'],
    'recall of 0 months' => [['recall_months' => 0], 'recall_months', 'between'],
    'recall of 61 months' => [['recall_months' => 61], 'recall_months', 'between'],
]);

it('reports each PD error once, however many lines carry a PD', function () {
    $this->actingAs(rxUser(), 'sanctum');
    $both = [rxLine(['pd' => '31.0']), rxLine(['eye' => 'os', 'pd' => '31.5'])];

    rxRecord(['pd_binocular' => '62.0', 'lines' => $both])->assertUnprocessable()
        ->assertJsonPath('errors', ['pd_binocular' => [['code' => 'pd_conflict', 'params' => []]]]);
    rxRecord(['purpose' => ['distance', 'contact'], 'lines' => [rxLine(['pd' => '31.0']), rxLine(['kind' => 'contact'])]])
        ->assertUnprocessable()->assertJsonPath('errors', ['lines' => [['code' => 'pd_incomplete', 'params' => []]]]);

    rxRecord(['lines' => $both])->assertCreated()->assertJsonPath('data.lines.1.pd', '31.5');
    rxRecord(['pd_binocular' => '62.0', 'lines' => [rxLine(), rxLine(['eye' => 'os'])]])->assertCreated();
    $external = ['source' => 'external', 'examiner_id' => null, 'doctor_name' => 'x'];
    rxRecord([...$external, 'issued_on' => '2026-12-20', 'examined_on' => '2026-12-20'])->assertCreated();
});

it('takes an ADD on a contact line for near vision', function () {
    $this->actingAs(rxUser(), 'sanctum');

    rxRecord(['purpose' => ['near', 'contact'], 'lines' => [rxLine(), rxLine(['kind' => 'contact', 'add' => '1.50'])]])
        ->assertCreated()->assertJsonPath('data.lines.1.add', '1.50');
});

it('takes an ADD on a contact line for contact lenses alone (multifocal), and keeps it through a correction', function () {
    $this->actingAs(rxUser(), 'sanctum');
    $contact = fn (string $eye) => ['eye' => $eye, 'kind' => 'contact', 'sph' => '-1.00', 'add' => '2.00', 'bc' => '8.60'];

    $id = rxRecord(['purpose' => ['contact'], 'lines' => [$contact('od'), $contact('os')]])
        ->assertCreated()->assertJsonPath('data.lines.0.add', '2.00')->assertJsonPath('data.lines.1.add', '2.00')->json('data.id');

    rxCorrect($id, ['purpose' => ['contact'], 'lines' => [$contact('od'), $contact('os')]])
        ->assertCreated()->assertJsonPath('data.lines.0.add', '2.00');
});

it('still refuses an ADD on a spectacle line when only distance and contact lenses are asked for', function () {
    $this->actingAs(rxUser(), 'sanctum');

    expect(rxCode(rxRecord(['purpose' => ['distance', 'contact'], 'lines' => [
        rxLine(['add' => '1.50']), rxLine(['kind' => 'contact', 'add' => '1.50']),
    ]]), 'lines.0.add'))->toBe('add_not_allowed')
        ->and(rxRecord(['purpose' => ['distance', 'contact'], 'lines' => [rxLine(), rxLine(['kind' => 'contact', 'add' => '1.50'])]])
            ->assertCreated()->json('data.lines.1.add'))->toBe('1.50');
});

it('records no new prescription for an archived customer, but corrects an existing one', function () {
    $this->actingAs(rxUser(), 'sanctum');
    $existing = rxRecord()->assertCreated()->json('data.id');
    $this->customer->update(['archived_at' => now()]);

    expect(rxCode(rxRecord(), 'customer'))->toBe('customer_archived')
        ->and(Prescription::query()->count())->toBe(1)
        ->and(DB::table('document_sequences')->where('type', 'prescription')->value('next_number'))->toBe(2);

    rxCorrect($existing)->assertCreated()->assertJsonPath('data.corrects_id', $existing);
});

it('lets a correction keep an examiner who can no longer be named, and checks a new one', function () {
    $this->actingAs(rxUser(), 'sanctum');
    $original = rxRecord()->assertCreated()->json('data.id');
    $this->examiner->update(['is_active' => false]);
    $other = rxUser(['prescriptions.examine'], Branch::factory()->create());

    expect(rxCode(rxCorrect($original, ['examiner_id' => $other->id]), 'examiner_id'))->toBe('examiner_not_eligible')
        ->and(rxCode(rxRecord(), 'examiner_id'))->toBe('examiner_not_eligible');

    rxCorrect($original)->assertCreated()->assertJsonPath('data.examiner.id', $this->examiner->id);
});

it('gives the range of a refused value', function () {
    $this->actingAs(rxUser(), 'sanctum');

    rxRecord(['lines' => [['eye' => 'od', 'kind' => 'spectacle', 'sph' => '30.25']]])->assertUnprocessable()
        ->assertJsonPath('errors', ['lines.0.sph' => [['code' => 'between', 'params' => ['min' => -30, 'max' => 30]]]]);
});

it('records glasses and contact lenses in one exam, with ADD for near and progressive', function () {
    $this->actingAs(rxUser(), 'sanctum');

    $response = rxRecord([
        'purpose' => ['contact', 'progressive', 'progressive'],
        'recall_months' => 6,
        'lines' => [
            rxLine(['sph' => '+1.25', 'add' => 2, 'prism' => '0.5', 'prism_base' => 'in', 'pd' => 31.5, 'height' => 18]),
            ['eye' => 'os', 'kind' => 'spectacle', 'sph' => '1.50', 'add' => '2.00', 'pd' => '32.0'],
            ['eye' => 'od', 'kind' => 'contact', 'sph' => '1.25', 'bc' => 8.6, 'dia' => '14.2', 'brand' => 'Acuvue'],
        ],
    ]);

    expect(rxCode($response, 'purpose.2'))->toBe('distinct');

    $response = rxRecord([
        'purpose' => ['contact', 'progressive'],
        'recall_months' => 6,
        'lines' => [
            rxLine(['sph' => '+1.25', 'add' => 2, 'prism' => '0.5', 'prism_base' => 'in', 'pd' => 31.5, 'height' => 18]),
            ['eye' => 'os', 'kind' => 'spectacle', 'sph' => '1.50', 'add' => '2.00', 'pd' => '32.0'],
            ['eye' => 'od', 'kind' => 'contact', 'sph' => '1.25', 'bc' => 8.6, 'dia' => '14.2', 'brand' => 'Acuvue'],
        ],
    ])->assertCreated();

    // Purposes in a fixed order, whatever order they came in.
    $response->assertJsonPath('data.purpose', ['progressive', 'contact'])
        ->assertJsonPath('data.recall_months', 6)
        ->assertJsonPath('data.lines.0.sph', '1.25')
        ->assertJsonPath('data.lines.0.add', '2.00')
        ->assertJsonPath('data.lines.0.prism', '0.50')
        ->assertJsonPath('data.lines.0.prism_base', 'in')
        ->assertJsonPath('data.lines.0.pd', '31.5')
        ->assertJsonPath('data.lines.0.height', '18.0')
        ->assertJsonPath('data.lines.2.kind', 'contact')
        ->assertJsonPath('data.lines.2.bc', '8.60')
        ->assertJsonPath('data.lines.2.dia', '14.20')
        ->assertJsonPath('data.lines.2.brand', 'Acuvue');

    expect($this->customer->refresh()->next_exam_due_on?->toDateString())->toBe('2027-06-30');
});

it('never changes or removes a saved prescription', function () {
    $this->actingAs(rxUser(), 'sanctum');
    $id = rxRecord()->assertCreated()->json('data.id');
    $prescription = Prescription::query()->findOrFail($id);
    $line = $prescription->lines->first();

    expect(fn () => $prescription->update(['notes' => 'changed']))->toThrow(LogicException::class, 'immutable')
        ->and(fn () => $prescription->delete())->toThrow(LogicException::class, 'immutable')
        ->and(fn () => $line->update(['sph' => '-3.00']))->toThrow(LogicException::class, 'immutable')
        ->and(fn () => $line->delete())->toThrow(LogicException::class, 'immutable');

    foreach (['PUT', 'PATCH', 'DELETE'] as $method) {
        $response = $this->withHeader('X-Branch-Id', $this->branch->id)
            ->json($method, $this->tenantUrl("/api/prescriptions/{$id}"), rxBody());
        // GET reads it; nothing else is allowed on it.
        expect($response->status())->toBe(405);
    }

    expect(PrescriptionLine::query()->where('prescription_id', $id)->pluck('sph')->all())->toEqualCanonicalizing(['-2.25', '0.00'])
        ->and(Prescription::query()->findOrFail($id)->notes)->toBeNull();
});

it('corrects a prescription with a new one, once', function () {
    $clerk = rxUser();
    $this->actingAs($clerk, 'sanctum');
    $original = Prescription::query()->findOrFail(rxRecord()->json('data.id'));

    $response = rxCorrect($original, ['recall_months' => 6, 'lines' => [['eye' => 'od', 'kind' => 'spectacle', 'sph' => '-2.50']]])
        ->assertCreated()
        ->assertJsonPath('data.number', 'RX-MAADI-2027-000002')
        ->assertJsonPath('data.customer_id', $this->customer->id)
        ->assertJsonPath('data.corrects_id', $original->id)
        ->assertJsonPath('data.lines.0.sph', '-2.50');
    $correction = Prescription::query()->findOrFail($response->json('data.id'));

    $event = AuditEvent::query()->where('event', 'prescription.corrected')->sole();
    expect($event->subject_id)->toBe($correction->id)
        ->and($event->branch_id)->toBe($this->branch->id)
        ->and($event->data)->toMatchArray(['number' => 'RX-MAADI-2027-000002', 'corrects' => 'RX-MAADI-2027-000001']);

    // The original stays as it was; the correction now drives the recall.
    expect(PrescriptionLine::query()->where('prescription_id', $original->id)->count())->toBe(2)
        ->and(app(LatestPrescription::class)->for($this->customer)?->id)->toBe($correction->id)
        ->and($this->customer->refresh()->next_exam_due_on?->toDateString())->toBe('2027-06-30');

    expect(rxCode(rxCorrect($original), 'prescription'))->toBe('already_corrected');

    // A correction may itself be corrected.
    $again = rxCorrect($correction, ['recall_months' => 24])->assertCreated()->json('data.id');
    expect(app(LatestPrescription::class)->for($this->customer)?->id)->toBe($again)
        ->and($this->customer->refresh()->next_exam_due_on?->toDateString())->toBe('2028-12-30')
        ->and(Prescription::query()->count())->toBe(3);

    $this->getJson($this->tenantUrl('/api/customers/'.$this->customer->id))
        ->assertJsonPath('data.latest_prescription.id', $again);
});

it('keeps the latest prescription when an older outside one is entered later', function () {
    $this->actingAs(rxUser(['customers.view', 'prescriptions.create']), 'sanctum');
    $newer = rxRecord(['examined_on' => '2026-12-01'])->assertCreated()->json('data.id');
    $due = $this->customer->refresh()->next_exam_due_on?->toDateString();

    rxRecord([
        'source' => 'external', 'examiner_id' => null, 'doctor_name' => 'د. منى', 'examined_on' => '2025-06-01', 'recall_months' => 6,
    ])->assertCreated();

    expect($due)->toBe('2027-12-01')
        ->and($this->customer->refresh()->next_exam_due_on?->toDateString())->toBe('2027-12-01')
        ->and(app(LatestPrescription::class)->for($this->customer)?->id)->toBe($newer);

    $this->getJson($this->tenantUrl('/api/customers/'.$this->customer->id))->assertOk()
        ->assertJsonPath('data.last_exam_on', '2026-12-01')
        ->assertJsonPath('data.latest_prescription.id', $newer)
        ->assertJsonPath('data.latest_prescription.number', 'RX-MAADI-2027-000001')
        ->assertJsonPath('data.latest_prescription.examined_on', '2026-12-01')
        ->assertJsonPath('data.latest_prescription.source', 'in_shop')
        ->assertJsonPath('data.latest_prescription.purpose', ['distance'])
        ->assertJsonPath('data.latest_prescription.lines.0.sph', '-2.25');

    // Same exam date: the one recorded later is the latest.
    $this->travel(1)->minutes();
    $sameDay = rxRecord(['examined_on' => '2026-12-01', 'recall_months' => 3])->assertCreated()->json('data.id');
    expect(app(LatestPrescription::class)->for($this->customer)?->id)->toBe($sameDay)
        ->and($this->customer->refresh()->next_exam_due_on?->toDateString())->toBe('2027-03-01');
});

it('gives the PD baseline in the customer\'s latest prescription', function () {
    $this->actingAs(rxUser(), 'sanctum');
    rxRecord(['pd_binocular' => '63.5'])->assertCreated();
    $show = fn () => $this->getJson($this->tenantUrl('/api/customers/'.$this->customer->id))->assertOk();

    $show()->assertJsonPath('data.latest_prescription.pd_binocular', '63.5');

    $this->travel(1)->minutes();
    rxRecord(['lines' => [rxLine(['pd' => '31.0']), rxLine(['eye' => 'os', 'pd' => '32.5'])]])->assertCreated();
    $show()->assertJsonPath('data.latest_prescription.pd_binocular', null)
        ->assertJsonPath('data.latest_prescription.lines.0.pd', '31.0')
        ->assertJsonPath('data.latest_prescription.lines.1.pd', '32.5');
});

it('shows the last exam in the customer list and sorts by it', function () {
    $this->actingAs(rxUser(['customers.view', 'prescriptions.create']), 'sanctum');
    $recent = Customer::factory()->create(['name' => 'Recent']);
    $never = Customer::factory()->create(['name' => 'Never']);
    rxRecord(['examined_on' => '2026-01-10'])->assertCreated();
    $corrected = rxRecord(['examined_on' => '2026-12-20'], $recent)->assertCreated()->json('data.id');
    rxCorrect($corrected, ['examined_on' => '2026-12-15'])->assertCreated();

    $rows = fn (string $sort): array => array_map(
        fn (array $row): array => [$row['name'], $row['last_exam_on']],
        $this->getJson($this->tenantUrl('/api/customers?sort='.$sort))->assertOk()->json('data'),
    );

    // Never examined sorts as oldest; a corrected prescription no longer counts.
    expect($rows('last_exam'))->toBe([['Never', null], ['أحمد حسن', '2026-01-10'], ['Recent', '2026-12-15']])
        ->and($rows('-last_exam'))->toBe([['Recent', '2026-12-15'], ['أحمد حسن', '2026-01-10'], ['Never', null]]);

    $csv = $this->get($this->tenantUrl('/api/customers/export?sort=-last_exam'))->assertOk()->streamedContent();
    expect($csv)->toContain('2026-12-15')->toContain('2026-01-10')
        ->and($never->refresh()->next_exam_due_on)->toBeNull();
});

it('needs prescriptions.create and a branch', function () {
    $prescription = Prescription::query()->findOrFail(
        $this->actingAs(rxUser(), 'sanctum')->withHeader('X-Branch-Id', $this->branch->id)
            ->postJson($this->tenantUrl('/api/customers/'.$this->customer->id.'/prescriptions'), rxBody())->json('data.id'),
    );

    $this->actingAs(rxUser(['customers.view', 'customers.manage', 'prescriptions.examine']), 'sanctum');
    rxRecord()->assertForbidden();
    rxCorrect($prescription)->assertForbidden();
    $this->withHeader('X-Branch-Id', $this->branch->id)->getJson($this->tenantUrl('/api/examiners'))->assertForbidden();

    $this->actingAs(rxUser(), 'sanctum');
    $this->withHeaders(['X-Branch-Id' => ''])->postJson($this->tenantUrl('/api/customers/'.$this->customer->id.'/prescriptions'), rxBody())
        ->assertUnprocessable()->assertJsonPath('errors.branch.0.code', 'branch_required');

    expect(Prescription::query()->count())->toBe(1);
});

it('records and corrects nothing in a warehouse, where customers are still read', function () {
    $this->actingAs(rxUser(), 'sanctum');
    $original = rxRecord()->assertCreated()->json('data.id');
    $this->branch->update(['kind' => 'warehouse']);

    expect(rxCode(rxRecord(), 'branch'))->toBe('branch_not_shop')
        ->and(rxCode(rxCorrect($original), 'branch'))->toBe('branch_not_shop')
        ->and(Prescription::query()->count())->toBe(1);

    $this->withHeader('X-Branch-Id', $this->branch->id)->getJson($this->tenantUrl('/api/customers'))
        ->assertOk()->assertJsonPath('meta.total', 1);
    $this->getJson($this->tenantUrl("/api/prescriptions/{$original}"))->assertOk();
});
