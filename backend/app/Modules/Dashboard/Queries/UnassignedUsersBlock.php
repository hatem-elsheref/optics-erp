<?php

declare(strict_types=1);

namespace App\Modules\Dashboard\Queries;

use App\Modules\Auth\Models\User;
use App\Modules\Auth\Queries\ListUsers;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;

/** Active people with no branch to work in who are not meant to need one. */
final class UnassignedUsersBlock
{
    private const SHOWN = 10;

    public function __construct(private readonly ListUsers $users) {}

    /** @return Collection<int, User> the newest of them */
    public function handle(): Collection
    {
        return $this->query()
            ->orderByDesc('created_at')->orderByDesc('id')->limit(self::SHOWN)
            ->get(['id', 'name', 'created_at'])
            ->toBase();
    }

    public function count(): int
    {
        return $this->query()->count();
    }

    /** @return Builder<User> */
    private function query(): Builder
    {
        $homeless = User::query()->where('is_active', true)->whereDoesntHave('branches');
        $this->users->withoutAllBranches($homeless);

        return $homeless;
    }
}
