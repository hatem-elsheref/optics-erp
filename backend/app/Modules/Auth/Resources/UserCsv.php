<?php

declare(strict_types=1);

namespace App\Modules\Auth\Resources;

use App\Modules\Auth\Models\User;
use App\Modules\Branches\Models\Branch;
use App\Shared\Http\CsvDownload;

/** The staff list as CSV columns, worded in one language. */
final readonly class UserCsv
{
    private const COLUMNS = ['name', 'username', 'phone', 'role', 'branches', 'status', 'last_login_at', 'created_at'];

    public function __construct(private string $locale) {}

    /** @return list<string> */
    public function headers(): array
    {
        return array_map(fn (string $column): string => $this->word('users.'.$column), self::COLUMNS);
    }

    /** @return list<string|null> */
    public function row(User $user): array
    {
        return [
            $user->name,
            $user->username,
            $user->phone,
            $user->role->nameIn($this->locale),
            $user->branches->sortBy('code')->map(fn (Branch $branch): string => $branch->name)->implode($this->word('separator')),
            $this->word($user->is_active ? 'active' : 'inactive'),
            CsvDownload::time($user->last_login_at),
            CsvDownload::time($user->created_at),
        ];
    }

    private function word(string $key): string
    {
        return (string) trans('export.'.$key, locale: $this->locale);
    }
}
