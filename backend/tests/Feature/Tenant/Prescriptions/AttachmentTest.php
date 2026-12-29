<?php

declare(strict_types=1);

use App\Modules\Audit\Models\AuditEvent;
use App\Modules\Auth\Models\Role;
use App\Modules\Auth\Models\User;
use App\Modules\Branches\Models\Branch;
use App\Modules\Customers\Models\Customer;
use App\Modules\Prescriptions\Actions\SweepOrphanAttachments;
use App\Modules\Prescriptions\Models\Prescription;
use App\Modules\Prescriptions\Models\PrescriptionAttachment;
use Carbon\CarbonImmutable;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Testing\TestResponse;

beforeEach(function () {
    $this->travelTo(CarbonImmutable::parse('2026-12-28 10:00:00', 'UTC'));
    Storage::fake('local');
    $this->branch = Branch::factory()->create(['code' => 'ATT']);
    $this->customer = Customer::factory()->create(['name' => 'Mona']);
    $this->clerk = attUser();
    $this->actingAs($this->clerk, 'sanctum');
});

/** @param  list<string>  $permissions */
function attUser(array $permissions = ['customers.view', 'prescriptions.create'], string $name = 'Clerk'): User
{
    $user = User::factory()->create([
        'name' => $name,
        'role_id' => Role::factory()->create(['permissions' => $permissions])->id,
    ]);
    $user->branches()->attach(test()->branch->id);

    return $user;
}

function attFixture(string $name = 'gps.jpg'): UploadedFile
{
    return new UploadedFile(base_path("tests/Support/Fixtures/files/{$name}"), 'IMG_0042.jpg', 'image/jpeg', null, true);
}

/** A file whose bytes are the given content. */
function attFile(string $content, string $name): UploadedFile
{
    $path = tempnam(sys_get_temp_dir(), 'att');
    file_put_contents($path, $content);

    return new UploadedFile($path, $name, null, null, true);
}

function attPdf(): UploadedFile
{
    return attFile("%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n", 'insurance.pdf');
}

/** @param  array<string, mixed>  $fields */
function attUpload(array $fields = [], ?Customer $customer = null): TestResponse
{
    $fields += ['file' => attFixture()];

    return test()->withHeader('X-Branch-Id', test()->branch->id)
        ->post(test()->tenantUrl('/api/customers/'.($customer ?? test()->customer)->id.'/attachments'), $fields, [
            'Accept' => 'application/json',
        ]);
}

/** A stored prescription of the customer, written directly. */
function attPrescription(?Customer $customer = null, string $examinedOn = '2026-12-01'): Prescription
{
    static $n = 0;
    $prescription = new Prescription([
        'source' => 'external', 'doctor_name' => 'Dr. Out', 'examined_on' => $examinedOn, 'purpose' => ['distance'],
        'recall_months' => 12,
    ]);
    $prescription->customer_id = ($customer ?? test()->customer)->id;
    $prescription->branch_id = test()->branch->id;
    $prescription->recorded_by = test()->clerk->id;
    $prescription->number = 'RX-ATT-2026-'.str_pad((string) ++$n, 6, '0', STR_PAD_LEFT);
    $prescription->save();
    $prescription->lines()->create(['eye' => 'od', 'kind' => 'spectacle', 'sph' => '-1.00']);

    return $prescription;
}

/**
 * An attachment row with a stored file, written directly.
 *
 * @param  array<string, mixed>  $attributes
 */
function attRow(array $attributes = []): PrescriptionAttachment
{
    $path = 'attachments/'.str()->ulid().'.jpg';
    Storage::disk('local')->put($path, 'bytes');

    $attachment = new PrescriptionAttachment;
    $attachment->forceFill([
        'customer_id' => test()->customer->id, 'path' => $path, 'original_name' => 'a.jpg', 'mime' => 'image/jpeg',
        'size' => 5, 'pending' => false, 'uploaded_by' => test()->clerk->id, ...$attributes,
    ])->save();

    return $attachment;
}

function attCode(TestResponse $response, string $field): ?string
{
    $response->assertUnprocessable();

    return $response->json('errors')[$field][0]['code'] ?? null;
}

it('uploads a photo from the prescription form, kept privately and pending until linked', function () {
    $response = attUpload(['pending' => '1'])->assertCreated();

    $attachment = PrescriptionAttachment::query()->sole();
    $response->assertJsonPath('data.id', $attachment->id)
        ->assertJsonPath('data.customer_id', $this->customer->id)
        ->assertJsonPath('data.prescription_id', null)
        ->assertJsonPath('data.pending', true)
        ->assertJsonPath('data.original_name', 'IMG_0042.jpg')
        ->assertJsonPath('data.mime', 'image/jpeg')
        ->assertJsonPath('data.uploaded_by', ['id' => $this->clerk->id, 'name' => 'Clerk'])
        ->assertJsonPath('data.created_at', '2026-12-28T10:00:00+00:00')
        ->assertJsonMissingPath('data.path');

    expect($response->json('data.size'))->toBe($attachment->size)
        ->and($attachment->size)->toBe(Storage::disk('local')->size($attachment->path))
        ->and($attachment->path)->toStartWith('attachments/')->not->toContain('public')
        ->and($attachment->path)->not->toContain('IMG_0042');
    Storage::disk('local')->assertExists($attachment->path);

    $event = AuditEvent::query()->where('event', 'attachment.uploaded')->sole();
    expect($event->subject_type)->toBe('attachment')
        ->and($event->subject_id)->toBe($attachment->id)
        ->and($event->branch_id)->toBe($this->branch->id)
        ->and($event->data)->toEqual([
            'customer_id' => $this->customer->id, 'customer_code' => $this->customer->code, 'prescription_id' => null,
            'original_name' => 'IMG_0042.jpg', 'mime' => 'image/jpeg', 'size' => $attachment->size, 'pending' => true,
        ])
        ->and(json_encode($event->toArray()))->not->toContain($attachment->path)->not->toContain('signature');
});

it('re-encodes images so no EXIF or GPS survives', function () {
    $original = base_path('tests/Support/Fixtures/files/gps.jpg');
    expect(exif_read_data($original, 'GPS'))->toBeArray();

    attUpload()->assertCreated();

    $stored = tempnam(sys_get_temp_dir(), 'att');
    file_put_contents($stored, Storage::disk('local')->get(PrescriptionAttachment::query()->sole()->path));
    $exif = @exif_read_data($stored);

    expect($exif === false || ! isset($exif['GPSLatitude']))->toBeTrue()
        ->and(@exif_read_data($stored, 'GPS'))->toBeFalse()
        ->and(getimagesize($stored)[0])->toBe(40);
});

it('takes png and webp images and pdf documents', function () {
    attUpload(['file' => UploadedFile::fake()->image('scan.png', 30, 20)])->assertCreated()->assertJsonPath('data.mime', 'image/png');
    attUpload(['file' => UploadedFile::fake()->image('photo.webp', 30, 20)])->assertCreated()->assertJsonPath('data.mime', 'image/webp');
    $pdf = attPdf();
    $bytes = file_get_contents($pdf->getPathname());
    $response = attUpload(['file' => $pdf])->assertCreated()->assertJsonPath('data.mime', 'application/pdf')
        ->assertJsonPath('data.original_name', 'insurance.pdf');

    expect(Storage::disk('local')->get(PrescriptionAttachment::query()->findOrFail($response->json('data.id'))->path))->toBe($bytes);
});

it('refuses files that are too large, of another kind or unreadable', function () {
    expect(attCode(attUpload(['file' => null]), 'file'))->toBe('required')
        ->and(attCode(attUpload(['file' => UploadedFile::fake()->create('huge.pdf', 8 * 1024 + 1, 'application/pdf')]), 'file'))
        ->toBe('max')
        ->and(attCode(attUpload(['file' => attFile('just some text', 'notes.jpg')]), 'file'))->toBe('mimetypes')
        ->and(attCode(attUpload(['file' => attFile('<svg xmlns="http://www.w3.org/2000/svg"></svg>', 'x.svg')]), 'file'))->toBe('mimetypes')
        ->and(attCode(attUpload(['file' => attFile("\xFF\xD8\xFF\xE0".str_repeat("\x00", 64), 'broken.jpg')]), 'file'))
        ->toBe('file_unreadable');

    expect(PrescriptionAttachment::query()->count())->toBe(0)
        ->and(Storage::disk('local')->allFiles())->toBe([]);
});

it('attaches to a prescription of the same customer only, at most 5 standing', function () {
    $prescription = attPrescription();
    $other = attPrescription(Customer::factory()->create());

    expect(attCode(attUpload(['prescription_id' => $other->id]), 'prescription_id'))->toBe('exists')
        ->and(attCode(attUpload(['prescription_id' => $prescription->id, 'pending' => '1']), 'prescription_id'))
        ->toBe('prohibited_if_accepted');

    attUpload(['prescription_id' => $prescription->id])->assertCreated()
        ->assertJsonPath('data.prescription_id', $prescription->id)
        ->assertJsonPath('data.pending', false);
    attRow(['prescription_id' => $prescription->id, 'removed_at' => now()]);
    foreach (range(1, 4) as $i) {
        attRow(['prescription_id' => $prescription->id]);
    }

    // The removed one does not count.
    expect(attCode(attUpload(['prescription_id' => $prescription->id]), 'prescription_id'))->toBe('too_many_attachments')
        ->and(PrescriptionAttachment::query()->where('prescription_id', $prescription->id)->count())->toBe(6);
});

it('refuses uploads for an archived customer', function () {
    $this->customer->forceFill(['archived_at' => now()])->save();

    expect(attCode(attUpload(), 'customer'))->toBe('customer_archived');
});

it('needs the permissions: upload and remove with prescriptions.create, list and open with customers.view', function () {
    $attachment = attRow();
    $viewer = attUser(['customers.view']);
    $this->actingAs($viewer, 'sanctum');

    attUpload()->assertForbidden();
    $this->withHeader('X-Branch-Id', $this->branch->id)
        ->deleteJson($this->tenantUrl("/api/attachments/{$attachment->id}"))->assertForbidden();
    $this->getJson($this->tenantUrl("/api/customers/{$this->customer->id}/attachments"))->assertOk();
    $this->getJson($this->tenantUrl("/api/attachments/{$attachment->id}/url"))->assertOk();

    $this->actingAs(attUser(['prescriptions.create']), 'sanctum');
    $this->getJson($this->tenantUrl("/api/customers/{$this->customer->id}/attachments"))->assertForbidden();
    $this->getJson($this->tenantUrl("/api/attachments/{$attachment->id}/url"))->assertForbidden();

    // Writes need the branch.
    $this->actingAs($this->clerk, 'sanctum');
    $this->withoutHeader('X-Branch-Id')
        ->post($this->tenantUrl("/api/customers/{$this->customer->id}/attachments"), ['file' => attFixture()], [
            'Accept' => 'application/json',
        ])
        ->assertUnprocessable()->assertJsonPath('errors.branch.0.code', 'branch_required');
});

it('lists the customer documents and linked photos, newest first, paged, without pending or removed ones', function () {
    $prescription = attPrescription();
    $linked = attRow(['prescription_id' => $prescription->id, 'created_at' => now()->subDays(2)]);
    $document = attRow(['original_name' => 'id-card.jpg', 'created_at' => now()->subDay()]);
    attRow(['pending' => true]);
    attRow(['removed_at' => now()]);
    $other = Customer::factory()->create();
    attRow(['customer_id' => $other->id]);

    $response = $this->getJson($this->tenantUrl("/api/customers/{$this->customer->id}/attachments?per_page=10"))->assertOk();

    expect(array_column($response->json('data'), 'id'))->toBe([$document->id, $linked->id])
        ->and($response->json('meta'))
        ->toBe(['current_page' => 1, 'per_page' => 10, 'total' => 2, 'last_page' => 1, 'from' => 1, 'to' => 2])
        ->and($response->json('data.0'))->toBe([
            'id' => $document->id, 'customer_id' => $this->customer->id, 'prescription_id' => null, 'pending' => false,
            'original_name' => 'id-card.jpg', 'mime' => 'image/jpeg', 'size' => 5,
            'uploaded_by' => ['id' => $this->clerk->id, 'name' => 'Clerk'], 'created_at' => '2026-12-27T10:00:00+00:00',
        ]);

    $this->getJson($this->tenantUrl("/api/customers/{$this->customer->id}/attachments?prescription_id={$prescription->id}"))
        ->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $linked->id);
});

it('removes an attachment softly: hidden at once, the file kept for the sweeper', function () {
    $attachment = attRow(['original_name' => 'card.jpg']);

    $this->withHeader('X-Branch-Id', $this->branch->id)->deleteJson($this->tenantUrl("/api/attachments/{$attachment->id}"))
        ->assertOk()->assertJsonPath('data', null);

    expect($attachment->refresh()->removed_at?->toIso8601String())->toBe('2026-12-28T10:00:00+00:00');
    Storage::disk('local')->assertExists($attachment->path);

    $event = AuditEvent::query()->where('event', 'attachment.removed')->sole();
    expect($event->subject_id)->toBe($attachment->id)
        ->and($event->subject_label)->toBe('card.jpg')
        ->and($event->branch_id)->toBe($this->branch->id)
        ->and(json_encode($event->data))->not->toContain($attachment->path);

    $this->withHeader('X-Branch-Id', $this->branch->id)
        ->deleteJson($this->tenantUrl("/api/attachments/{$attachment->id}"))->assertNotFound();
    $this->getJson($this->tenantUrl("/api/attachments/{$attachment->id}/url"))->assertNotFound();
});

it('opens an attachment through a signed URL that works for 5 minutes and for that attachment only', function () {
    $id = attUpload(['file' => attPdf()])->assertCreated()->json('data.id');
    $other = attRow();

    $response = $this->getJson($this->tenantUrl("/api/attachments/{$id}/url"))->assertOk()
        ->assertJsonPath('data.expires_at', '2026-12-28T10:05:00+00:00');
    $url = $response->json('data.url');
    expect($url)->toContain("/files/attachments/{$id}?")->toContain('signature=')->toContain('expires=');

    // No session needed.
    $this->app['auth']->forgetGuards();
    $file = $this->withHeaders([])->get($url)->assertOk();
    expect($file->headers->get('Content-Type'))->toBe('application/pdf')
        ->and($file->headers->get('Content-Disposition'))->toStartWith('inline;')->toContain('insurance.pdf')
        ->and($file->headers->get('X-Content-Type-Options'))->toBe('nosniff')
        ->and($file->headers->get('Content-Security-Policy'))->toBe("sandbox; default-src 'none'")
        ->and($file->headers->get('Cache-Control'))->toContain('no-store')->toContain('private')
        ->and($file->streamedContent())->toStartWith('%PDF-1.4');

    // The signature of one attachment does not open another.
    $this->get(str_replace($id, $other->id, $url))->assertForbidden();
    // Nor without it.
    $this->get($this->tenantUrl("/files/attachments/{$id}"))->assertForbidden();

    $this->travel(6)->minutes();
    $this->get($url)->assertForbidden();
});

it('stops a signed URL once the attachment is removed', function () {
    $attachment = attRow();
    $url = $this->getJson($this->tenantUrl("/api/attachments/{$attachment->id}/url"))->json('data.url');
    $attachment->forceFill(['removed_at' => now()])->save();

    $this->get($url)->assertNotFound();
});

it('sweeps pending uploads never linked after 24 hours and removed files after 30 days, nothing else', function () {
    $orphan = attRow(['pending' => true, 'created_at' => now()->subHours(25)]);
    $youngOrphan = attRow(['pending' => true, 'created_at' => now()->subHours(23)]);
    $document = attRow(['created_at' => now()->subDays(40)]);
    $linked = attRow(['prescription_id' => attPrescription()->id, 'created_at' => now()->subDays(40)]);
    $removedLong = attRow(['created_at' => now()->subDays(60), 'removed_at' => now()->subDays(31)]);
    $removedRecently = attRow(['created_at' => now()->subDays(60), 'removed_at' => now()->subDays(29)]);

    $swept = app(SweepOrphanAttachments::class)->handle();

    expect($swept)->toBe(2)
        ->and(PrescriptionAttachment::query()->pluck('id')->all())
        ->toEqualCanonicalizing([$youngOrphan->id, $document->id, $linked->id, $removedRecently->id]);
    Storage::disk('local')->assertMissing([$orphan->path, $removedLong->path]);
    Storage::disk('local')->assertExists([$youngOrphan->path, $document->path, $linked->path, $removedRecently->path]);
});

it('runs the sweeper every hour', function () {
    $events = collect(app(Schedule::class)->events())
        ->filter(fn ($event) => str_contains((string) $event->command, 'prescriptions:sweep-attachments'));

    expect($events)->toHaveCount(1)
        ->and($events->first()->expression)->toBe('0 * * * *');
});

it('links pending uploads of the same customer when a prescription is recorded', function () {
    $examiner = attUser(['prescriptions.examine'], 'Dr. Samir');
    $first = attRow(['pending' => true]);
    $second = attRow(['pending' => true]);
    $body = fn (array $ids) => [
        'source' => 'in_shop', 'examiner_id' => $examiner->id, 'purpose' => ['distance'],
        'lines' => [['eye' => 'od', 'kind' => 'spectacle', 'sph' => '-1.00']], 'attachment_ids' => $ids,
    ];
    $record = fn (array $ids) => $this->withHeader('X-Branch-Id', $this->branch->id)
        ->postJson($this->tenantUrl("/api/customers/{$this->customer->id}/prescriptions"), $body($ids));

    $id = $record([$first->id, $second->id])->assertCreated()->json('data.id');

    foreach ([$first, $second] as $attachment) {
        expect($attachment->refresh()->prescription_id)->toBe($id)->and($attachment->pending)->toBeFalse();
    }

    // Already linked, removed, another customer's, or unknown: nothing is recorded.
    $removed = attRow(['pending' => true, 'removed_at' => now()]);
    $foreign = attRow(['pending' => true, 'customer_id' => Customer::factory()->create()->id]);
    foreach ([$first->id, $removed->id, $foreign->id, (string) str()->ulid()] as $bad) {
        expect(attCode($record([$bad]), 'attachment_ids'))->toBe('attachment_unavailable');
    }
    expect(Prescription::query()->count())->toBe(1);

    $six = array_map(fn () => attRow(['pending' => true])->id, range(1, 6));
    expect(attCode($record($six), 'attachment_ids'))->toBe('too_many_attachments')
        ->and(Prescription::query()->count())->toBe(1);

    // A correction links its own.
    $third = attRow(['pending' => true]);
    $correction = $this->withHeader('X-Branch-Id', $this->branch->id)
        ->postJson($this->tenantUrl("/api/prescriptions/{$id}/correct"), $body([$third->id]))->assertCreated()->json('data.id');
    expect($third->refresh()->prescription_id)->toBe($correction);
});

it('drops folders, control and direction-flipping characters from the shown name', function () {
    $name = "../x/IMG\u{202E}gpj.exe\u{0007}.jpg";
    $file = new UploadedFile(base_path('tests/Support/Fixtures/files/gps.jpg'), $name, 'image/jpeg', null, true);

    attUpload(['file' => $file])->assertCreated()->assertJsonPath('data.original_name', 'IMGgpj.exe.jpg');
});

it('takes at most 30 uploads a minute from one person', function () {
    foreach (range(1, 30) as $i) {
        attUpload(['file' => null])->assertUnprocessable();
    }

    attUpload(['file' => null])->assertTooManyRequests()->assertJsonPath('errors.request.0.code', 'too_many_requests');

    // Someone else is not held up.
    $this->actingAs(attUser(), 'sanctum');
    attUpload(['file' => null])->assertUnprocessable();
});

it('takes no prescription photo in a warehouse, but still a customer document', function () {
    $prescription = attPrescription();
    $this->branch->update(['kind' => 'warehouse']);

    expect(attCode(attUpload(['pending' => '1']), 'branch'))->toBe('branch_not_shop')
        ->and(attCode(attUpload(['prescription_id' => $prescription->id]), 'branch'))->toBe('branch_not_shop')
        ->and(PrescriptionAttachment::query()->count())->toBe(0)
        ->and(Storage::disk('local')->allFiles())->toBe([]);

    attUpload()->assertCreated();
});
