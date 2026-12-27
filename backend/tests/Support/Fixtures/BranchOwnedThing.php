<?php

declare(strict_types=1);

namespace Tests\Support\Fixtures;

use App\Shared\Branching\BelongsToBranch;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;

/**
 * Test-only branch-owned model; phase 0 has no real one yet.
 *
 * @property string $id
 * @property string $branch_id
 * @property string $name
 */
final class BranchOwnedThing extends Model
{
    use BelongsToBranch;
    use HasUlids;

    protected $fillable = ['branch_id', 'name'];
}
