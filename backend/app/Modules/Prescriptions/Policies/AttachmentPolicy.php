<?php

declare(strict_types=1);

namespace App\Modules\Prescriptions\Policies;

use App\Modules\Auth\Models\User;
use App\Modules\Prescriptions\Models\PrescriptionAttachment;

/** Attachments go with their customer: seen by whoever sees customers, added and removed by whoever records prescriptions. */
final class AttachmentPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->hasPermission('customers.view');
    }

    /** Also getting a signed URL to open it. */
    public function view(User $user, PrescriptionAttachment $attachment): bool
    {
        return $user->hasPermission('customers.view');
    }

    public function create(User $user): bool
    {
        return $user->hasPermission('prescriptions.create');
    }

    public function delete(User $user, PrescriptionAttachment $attachment): bool
    {
        return $user->hasPermission('prescriptions.create');
    }
}
