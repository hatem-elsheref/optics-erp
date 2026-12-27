<?php

declare(strict_types=1);

namespace App\Shared\Branching;

use App\Modules\Branches\Models\Branch;

/**
 * The branch this request or job works in. Resolve it from the container; it is scoped.
 */
final class CurrentBranch
{
    private ?Branch $branch = null;

    public function set(Branch $branch): void
    {
        $this->branch = $branch;
    }

    /** @throws MissingBranchContext */
    public function get(): Branch
    {
        return $this->branch ?? throw new MissingBranchContext;
    }

    /** @throws MissingBranchContext */
    public function id(): string
    {
        return $this->get()->id;
    }

    public function has(): bool
    {
        return $this->branch !== null;
    }

    public function clear(): void
    {
        $this->branch = null;
    }
}
