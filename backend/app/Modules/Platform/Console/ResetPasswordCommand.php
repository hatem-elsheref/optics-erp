<?php

declare(strict_types=1);

namespace App\Modules\Platform\Console;

use App\Modules\Auth\Data\OperatorPasswordReset;
use App\Modules\Platform\Actions\ResetStaffPassword;
use App\Modules\Platform\Console\Concerns\FindsTenant;
use Illuminate\Console\Command;
use Illuminate\Support\Str;
use Symfony\Component\Console\Output\OutputInterface;

final class ResetPasswordCommand extends Command
{
    use FindsTenant;

    protected $signature = 'platform:reset-password
        {tenant : Tenant id}
        {login : The person\'s mobile number or username}';

    protected $description = 'Set a new password for someone in a shop and sign them out everywhere';

    public function handle(ResetStaffPassword $reset): int
    {
        $tenant = $this->findTenant();

        if ($tenant === null) {
            return self::FAILURE;
        }

        $password = Str::password(12, symbols: false);

        if (! $reset->handle($tenant, new OperatorPasswordReset(Str::trim((string) $this->argument('login')), $password))) {
            $this->error("No one in \"{$tenant->id}\" signs in with that login.");

            return self::FAILURE;
        }

        $this->info("Password reset in \"{$tenant->id}\"; they are signed out everywhere.");
        // Raw: the console would read "<...>" in it as formatting.
        $this->output->writeln("Password (shown once): {$password}", OutputInterface::OUTPUT_RAW);

        return self::SUCCESS;
    }
}
