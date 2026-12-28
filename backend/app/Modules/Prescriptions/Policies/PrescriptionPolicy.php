<?php

declare(strict_types=1);

namespace App\Modules\Prescriptions\Policies;

use App\Modules\Auth\Models\User;
use App\Modules\Prescriptions\Models\Prescription;

/** Prescriptions belong to the whole shop, like their customers. */
final class PrescriptionPolicy
{
    /** Whoever sees customers sees their prescriptions. */
    public function view(User $user, Prescription $prescription): bool
    {
        return $user->hasPermission('customers.view');
    }

    /** Both sources; also listing who may be named examiner. */
    public function create(User $user): bool
    {
        return $user->hasPermission('prescriptions.create');
    }

    /** A correction is a new prescription: the original stays, the trail shows who corrected it. */
    public function correct(User $user, Prescription $prescription): bool
    {
        return $user->hasPermission('prescriptions.create');
    }
}
