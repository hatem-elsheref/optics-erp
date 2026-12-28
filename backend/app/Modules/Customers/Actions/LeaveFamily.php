<?php

declare(strict_types=1);

namespace App\Modules\Customers\Actions;

use App\Modules\Customers\Models\Customer;
use App\Modules\Customers\Models\Family;
use App\Shared\Http\ApiError;
use Illuminate\Support\Collection;

/**
 * A member leaving their family, inside the caller's transaction. The caller has already locked every member's row,
 * then the family row (customers first, in id order, as every family write). The holder cannot leave while others
 * remain. A family left with one member dissolves, and only when that member has a phone of their own; the leaver is
 * left with no family. Not audited here: the caller records it as a removal or a move.
 */
final class LeaveFamily
{
    /**
     * @param  Collection<int, Customer>  $others  the family's other members, locked
     * @param  bool  $ownPhone  the leaver will be on their own, so needs a phone (a move gives them another family's holder)
     * @param  string  $field  where a refusal is reported
     * @return bool whether the family dissolved (and was deleted)
     */
    public function handle(Family $family, Customer $member, Collection $others, bool $ownPhone, string $field): bool
    {
        if ($family->holder_customer_id === $member->id && $others->isNotEmpty()) {
            ApiError::make($field, 'holder_change_required');
        }

        if ($ownPhone && $member->mobile === null) {
            ApiError::make($field, 'member_needs_mobile');
        }

        $dissolves = $others->count() <= 1;

        if ($dissolves && $others->contains(fn (Customer $other): bool => $other->mobile === null)) {
            ApiError::make($field, 'member_needs_mobile');
        }

        $member->update(['family_id' => null, 'relationship' => null]);

        if (! $dissolves) {
            return false;
        }

        $others->each(fn (Customer $other) => $other->update(['family_id' => null, 'relationship' => null]));
        $family->delete();

        return true;
    }
}
