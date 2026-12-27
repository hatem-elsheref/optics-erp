<?php

declare(strict_types=1);

namespace App\Shared\Http;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\ClosureValidationRule;
use Illuminate\Validation\ValidationException;

/**
 * The one error shape of the API: {message, errors: {field: [{code, params}]}}.
 *
 * A validation message is either a code ("account_inactive"), a code with params (['over_max', ['max' => 20]],
 * nested once more in ValidationException::withMessages), or a Laravel rule sentence, which becomes the rule
 * name ("required", "max") with the rule's parameters.
 */
final class ErrorEnvelope
{
    private const CODE = '/^[a-z][a-z0-9_]*$/';

    /** Names of the parameters each rule takes, in order. Rules not listed expose none (e.g. unique/exists). */
    private const PARAMS = [
        'max' => ['max'], 'min' => ['min'], 'size' => ['size'], 'between' => ['min', 'max'],
        'digits' => ['digits'], 'digits_between' => ['min', 'max'], 'max_digits' => ['max'], 'min_digits' => ['min'],
        'decimal' => ['min', 'max'], 'multiple_of' => ['value'], 'date_format' => ['format'],
        'gt' => ['value'], 'gte' => ['value'], 'lt' => ['value'], 'lte' => ['value'],
        'after' => ['date'], 'after_or_equal' => ['date'], 'before' => ['date'], 'before_or_equal' => ['date'], 'date_equals' => ['date'],
        'same' => ['other'], 'different' => ['other'], 'required_if' => ['other', 'value'], 'required_unless' => ['other', 'value'],
    ];

    /** Rules whose parameters are one list. */
    private const LISTS = [
        'in', 'not_in', 'mimes', 'mimetypes', 'extensions', 'starts_with', 'ends_with',
        'required_with', 'required_with_all', 'required_without', 'required_without_all', 'required_array_keys',
    ];

    public static function render(ApiError|ValidationException $e, Request $request): ?JsonResponse
    {
        if ($e instanceof ApiError) {
            return self::response($e->getMessage(), [$e->field => [self::entry($e->errorCode, $e->params)]], $e->status);
        }

        // Web forms keep Laravel's redirect with errors.
        if (! $request->is('api/*') && ! $request->expectsJson()) {
            return null;
        }

        return self::response('The given data was invalid.', self::validationErrors($e), $e->status);
    }

    /**
     * @return array<string, list<array{code: string, params: object}>>
     */
    private static function validationErrors(ValidationException $e): array
    {
        $failed = $e->validator->failed();
        $errors = [];

        foreach ($e->errors() as $field => $messages) {
            // Failed rules are recorded in the order their messages were added.
            $rules = $failed[$field] ?? [];
            $names = array_keys($rules);
            $next = 0;

            foreach ($messages as $message) {
                if (is_array($message) || preg_match(self::CODE, $message) === 1) {
                    [$code, $params] = is_array($message) ? [$message[0], $message[1] ?? []] : [$message, []];
                    $errors[$field][] = self::entry($code, $params);

                    // A code from a custom rule uses up that rule's record.
                    if (str_contains($names[$next] ?? '', '\\')) {
                        $next++;
                    }

                    continue;
                }

                $rule = $names[$next++] ?? (string) end($names);
                $code = match ($rule) {
                    '', ClosureValidationRule::class => 'invalid',
                    default => Str::snake(class_basename($rule)),
                };
                $errors[$field][] = self::entry($code, self::params($code, $rules[$rule] ?? []));
            }
        }

        return $errors;
    }

    /**
     * @param  array<int, mixed>  $values
     * @return array<string, mixed>
     */
    private static function params(string $rule, array $values): array
    {
        if ($values === []) {
            return [];
        }

        if (in_array($rule, self::LISTS, true)) {
            return ['values' => array_values($values)];
        }

        $params = [];
        foreach (self::PARAMS[$rule] ?? [] as $i => $name) {
            if (isset($values[$i])) {
                $params[$name] = is_numeric($values[$i]) ? $values[$i] + 0 : $values[$i];
            }
        }

        return $params;
    }

    /**
     * @param  array<string, mixed>  $params
     * @return array{code: string, params: object}
     */
    private static function entry(string $code, array $params): array
    {
        return ['code' => $code, 'params' => (object) $params];
    }

    /**
     * @param  array<string, list<array{code: string, params: object}>>  $errors
     */
    private static function response(string $message, array $errors, int $status): JsonResponse
    {
        return new JsonResponse(['message' => $message, 'errors' => $errors], $status);
    }
}
