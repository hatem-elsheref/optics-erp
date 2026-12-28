<?php

declare(strict_types=1);

use App\Modules\Auth\Models\User;
use App\Modules\Branches\Models\Branch;
use App\Modules\Customers\Models\Customer;
use App\Modules\Prescriptions\Models\PrescriptionAttachment;
use Best\Blueprint\Tenancy\TenantDomains;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\URL;
use Tests\Support\WithoutTenantTransaction;

// A second shop needs real databases: nothing is rolled back, so what is written here is deleted by hand.
uses(WithoutTenantTransaction::class);

beforeEach(function () {
    $this->customer = Customer::factory()->create();
    $this->attachment = new PrescriptionAttachment;
    $this->attachment->forceFill([
        'customer_id' => $this->customer->id, 'path' => 'attachments/'.$this->customer->id.'/probe.pdf',
        'original_name' => 'probe.pdf', 'mime' => 'application/pdf', 'size' => 9, 'uploaded_by' => $this->customer->created_by,
    ])->save();
    Storage::disk(PrescriptionAttachment::DISK)->put($this->attachment->path, '%PDF-1.4 probe');
});

afterEach(function () {
    tenancy()->initialize($this->tenant());
    Storage::disk(PrescriptionAttachment::DISK)->delete($this->attachment->path);
    PrescriptionAttachment::query()->whereKey($this->attachment->id)->delete();
    $this->customer->delete();
    User::query()->whereKey($this->customer->created_by)->delete();
    Branch::query()->whereKey($this->customer->created_branch_id)->delete();
});

/** A signed file URL as the given shop's host would issue it. */
function signedFileUrl(string $shop, string $id): string
{
    $domains = app(TenantDomains::class);
    URL::forceRootUrl(rtrim($domains->url($domains->forTenant($shop)), '/'));

    try {
        return URL::temporarySignedRoute('files.attachment', now()->addMinutes(5), ['attachment' => $id]);
    } finally {
        URL::forceRootUrl(null);
    }
}

it('opens the file only on the shop that signed it', function () {
    $this->secondTenant();
    $mine = signedFileUrl('test', $this->attachment->id);
    $domains = app(TenantDomains::class);

    tenancy()->end();
    $this->get($mine)->assertOk();

    // The same link on another shop's host: its signature no longer matches.
    tenancy()->end();
    $this->get(str_replace($domains->forTenant('test'), $domains->forTenant('other'), $mine))->assertForbidden();

    // A valid signature from the other shop for this id: that shop has no such attachment.
    tenancy()->end();
    $this->get(signedFileUrl('other', $this->attachment->id))->assertNotFound();
});

it('sweeps every shop from the scheduled command', function () {
    $this->attachment->forceFill(['pending' => true, 'created_at' => now()->subHours(25)])->save();

    $this->artisan('prescriptions:sweep-attachments')->assertSuccessful();

    tenancy()->initialize($this->tenant());
    expect(PrescriptionAttachment::query()->whereKey($this->attachment->id)->exists())->toBeFalse()
        ->and(Storage::disk(PrescriptionAttachment::DISK)->exists($this->attachment->path))->toBeFalse();
});
