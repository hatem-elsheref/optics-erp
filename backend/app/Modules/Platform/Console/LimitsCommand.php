<?php

declare(strict_types=1);

namespace App\Modules\Platform\Console;

use App\Modules\Platform\Actions\ChangeTenantLimits;
use App\Modules\Platform\Console\Concerns\FindsTenant;
use App\Modules\Platform\Data\TenantLimits;
use App\Modules\Platform\Models\Tenant;
use App\Modules\Platform\Queries\CountTenantUsage;
use Carbon\CarbonImmutable;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Validator;

final class LimitsCommand extends Command
{
    use FindsTenant;

    protected $signature = 'platform:limits
        {tenant : Tenant id}
        {--max-branches= : Active branches allowed}
        {--max-users= : Active users allowed}
        {--trial-ends= : Last day of the trial, YYYY-MM-DD (UTC)}';

    protected $description = 'Change a shop\'s limits or extend its trial';

    public function handle(ChangeTenantLimits $change, CountTenantUsage $usage): int
    {
        $tenant = $this->findTenant();

        if ($tenant === null) {
            return self::FAILURE;
        }

        // Only what was passed: "required" then refuses an empty value, which other rules would let through.
        $given = array_filter($this->options(), static fn (mixed $value): bool => $value !== null);

        $validator = Validator::make($given, [
            'max-branches' => ['sometimes', 'required', 'integer', 'min:1', 'max:100000'],
            'max-users' => ['sometimes', 'required', 'integer', 'min:1', 'max:100000'],
            'trial-ends' => ['sometimes', 'required', 'date_format:Y-m-d'],
        ], [], ['max-branches' => '--max-branches', 'max-users' => '--max-users', 'trial-ends' => '--trial-ends']);

        if ($validator->fails()) {
            foreach ($validator->errors()->all() as $error) {
                $this->error($error);
            }

            return self::FAILURE;
        }

        $branches = $this->option('max-branches');
        $users = $this->option('max-users');
        $trialEnds = $this->option('trial-ends');

        if ($branches === null && $users === null && $trialEnds === null) {
            $this->error('Nothing to change: pass --max-branches, --max-users or --trial-ends.');

            return self::FAILURE;
        }

        $change->handle($tenant, new TenantLimits(
            $branches === null ? null : (int) $branches,
            $users === null ? null : (int) $users,
            $trialEnds === null ? null : CarbonImmutable::parse($trialEnds)->endOfDay(),
        ));

        $this->info("Tenant \"{$tenant->id}\" updated.");
        $this->warnIfOver($tenant, $usage);

        return self::SUCCESS;
    }

    private function warnIfOver(Tenant $tenant, CountTenantUsage $usage): void
    {
        $used = $usage->handle($tenant);

        if ($used === null) {
            return;
        }

        if ($used->branches > $tenant->max_branches) {
            $this->warn("Warning: {$used->branches} active branches, above the limit of {$tenant->max_branches}. No new one can be added.");
        }

        if ($used->users > $tenant->max_users) {
            $this->warn("Warning: {$used->users} active users, above the limit of {$tenant->max_users}. No new one can be added.");
        }
    }
}
