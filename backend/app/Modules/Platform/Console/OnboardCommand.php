<?php

declare(strict_types=1);

namespace App\Modules\Platform\Console;

use App\Modules\Auth\Support\PhoneNumber;
use App\Modules\Auth\Support\UserRules;
use App\Modules\Branches\Support\BranchRules;
use App\Modules\Platform\Actions\OnboardTenant;
use App\Modules\Platform\Data\OnboardingData;
use App\Modules\Platform\Exceptions\OnboardingCleanupFailed;
use App\Modules\Platform\Exceptions\OnboardingRefused;
use Best\Blueprint\Tenancy\TenantDomains;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use Symfony\Component\Console\Output\OutputInterface;
use Throwable;

final class OnboardCommand extends Command
{
    private const CODES = [
        'phone_invalid' => 'is not an Egyptian mobile number (e.g. 01012345678)',
        'username_phone_like' => 'must not look like a phone number',
    ];

    private const RESERVED = ['www', 'api', 'admin', 'app', 'mail', 'central', 'platform', 'static', 'assets'];

    protected $signature = 'platform:onboard
        {name : Tenant id, lowercase letters, numbers and dashes}
        {--domain= : Full domain, defaults to <name>.<base domain>}
        {--owner-name= : The owner\'s name (required)}
        {--owner-phone= : The owner\'s mobile number, used to sign in (required)}
        {--owner-username= : A username the owner may also sign in with}
        {--branch-name= : First branch\'s name (required)}
        {--branch-code= : First branch\'s code, used in document numbers (required)}
        {--trial-days=14 : Length of the trial}
        {--max-branches=1 : Active branches allowed}
        {--max-users=5 : Active users allowed}';

    protected $description = 'Onboard a shop: database, starter roles, first branch and owner (safe to re-run)';

    public function handle(OnboardTenant $onboard, TenantDomains $domains): int
    {
        $data = $this->validatedData($domains);

        if ($data === null) {
            return self::FAILURE;
        }

        try {
            $result = $onboard->handle($data);
        } catch (OnboardingRefused $e) {
            $this->error($e->getMessage());

            return self::FAILURE;
        } catch (OnboardingCleanupFailed $e) {
            report($e);
            $this->error("Onboarding failed: {$e->getPrevious()?->getMessage()}");
            $this->error($e->getMessage());

            return self::FAILURE;
        } catch (Throwable $e) {
            report($e);
            $this->error("Onboarding failed: {$e->getMessage()}");
            $this->line('Fix the problem and run the same command again.');

            return self::FAILURE;
        }

        if ($result->ownerPassword === null) {
            $this->info("Tenant \"{$data->name}\" is already onboarded: {$result->url}");

            return self::SUCCESS;
        }

        $this->info("Tenant \"{$data->name}\" is ready at {$result->url}");

        if (! $result->created) {
            $this->warn('The tenant existed: its name, status and limits were left as they were (platform:limits, platform:activate).');
        }

        $this->line("Owner signs in with: {$data->ownerPhone}");
        // Raw: the console would read "<...>" in it as formatting.
        $this->output->writeln("Password (shown once): {$result->ownerPassword}", OutputInterface::OUTPUT_RAW);

        return self::SUCCESS;
    }

    /** Hosts the platform keeps for itself, as a tenant name or anywhere in the subdomain. */
    private function reservedError(string $name, ?string $domain, string $base): ?string
    {
        $labels = [$name];

        if ($domain !== null) {
            $subdomain = str_ends_with($domain, ".{$base}") ? substr($domain, 0, -strlen(".{$base}")) : Str::before($domain, '.');
            $labels = [...$labels, ...explode('.', $subdomain)];
        }

        $reserved = array_values(array_intersect($labels, self::RESERVED));

        return $reserved === [] ? null : "\"{$reserved[0]}\" is reserved for the platform: choose another name or domain.";
    }

    /** Checked with the same rules as the API, before anything is created. */
    private function validatedData(TenantDomains $domains): ?OnboardingData
    {
        // Trimmed, and empty taken as not given, as the API does with what is typed into a form.
        $input = array_map(
            static fn (mixed $value): mixed => is_string($value) ? (Str::trim($value) === '' ? null : Str::trim($value)) : $value,
            $this->options(),
        );
        $name = Str::trim((string) $this->argument('name'));
        $domain = $input['domain'];
        $errors = array_filter([
            $domains->nameError($name),
            $domain === null ? null : $domains->domainError($domain),
            $this->reservedError($name, $domain, $domains->base()),
        ]);

        $input['owner-phone'] = PhoneNumber::normalise((string) $input['owner-phone']) ?? $input['owner-phone'];
        $input['branch-code'] = BranchRules::normaliseCode((string) $input['branch-code']);

        $rules = [
            'owner-name' => UserRules::name(),
            'owner-phone' => ['required', ...UserRules::phone()],
            'owner-username' => ['nullable', ...UserRules::username()],
            'branch-name' => BranchRules::name(),
            'branch-code' => BranchRules::code(),
            'trial-days' => ['required', 'integer', 'min:1', 'max:3650'],
            'max-branches' => ['required', 'integer', 'min:1', 'max:100000'],
            'max-users' => ['required', 'integer', 'min:1', 'max:100000'],
        ];
        $names = [];

        foreach (array_keys($rules) as $option) {
            $names[$option] = "--{$option}";
        }

        $validator = Validator::make($input, $rules, [], $names);

        foreach ($validator->errors()->messages() as $option => $messages) {
            foreach ($messages as $message) {
                $errors[] = isset(self::CODES[$message]) ? "--{$option} ".self::CODES[$message].'.' : $message;
            }
        }

        if ($errors !== []) {
            foreach ($errors as $error) {
                $this->error($error);
            }

            return null;
        }

        return new OnboardingData(
            $name,
            $domain,
            $input['owner-name'],
            $input['owner-phone'],
            $input['owner-username'],
            $input['branch-name'],
            $input['branch-code'],
            (int) $input['trial-days'],
            (int) $input['max-branches'],
            (int) $input['max-users'],
        );
    }
}
