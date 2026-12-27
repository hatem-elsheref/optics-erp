<?php

declare(strict_types=1);

namespace App\Modules\Auth\Actions;

use App\Modules\Auth\Models\User;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Signs a person out everywhere, or everywhere but one session. Every "remember me" cookie of theirs stops working:
 * without that, a device whose session was dropped would sign itself back in.
 */
final class RevokeUserSessions
{
    public function handle(User $user, ?string $exceptSessionId = null): void
    {
        $user->setRememberToken(Str::random(60));
        $user->save();

        DB::connection(config('session.connection'))
            ->table((string) config('session.table'))
            ->where('user_id', $user->id)
            ->when($exceptSessionId !== null, fn (Builder $query) => $query->where('id', '!=', $exceptSessionId))
            ->delete();
    }
}
