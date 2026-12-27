<?php

declare(strict_types=1);

namespace App\Shared\Http;

use Illuminate\Contracts\Validation\Rule;
use Illuminate\Validation\InvokableValidationRule;
use Illuminate\Validation\Validator;

/**
 * Laravel's validator, also remembering which rule produced each message, so ErrorEnvelope never has to guess.
 * Registered through Validator::resolver in AppServiceProvider.
 */
final class CodedValidator extends Validator
{
    /** @var array<string, array<string, array{rule: string, parameters: array<int, mixed>}>> field => message => rule */
    private array $sources = [];

    /**
     * The rule behind a message; null for messages no rule added (after hooks, errors()->add()).
     *
     * @return array{rule: string, parameters: array<int, mixed>}|null
     */
    public function sourceOf(string $field, string $message): ?array
    {
        return $this->sources[$field][$message] ?? null;
    }

    public function passes()
    {
        $this->sources = [];

        return parent::passes();
    }

    /**
     * @param  string  $attribute
     * @param  string  $rule
     * @param  array<int, mixed>  $parameters
     * @return void
     */
    public function addFailure($attribute, $rule, $parameters = [])
    {
        // messages() runs the rules first if nothing has yet, as the parent would.
        $before = $this->messages()->getMessages();

        parent::addFailure($attribute, $rule, $parameters);

        // The parent may have rewritten the parameters (wildcard paths), so read what it recorded.
        $this->remember($before, $rule, $this->failedRules[$this->replacePlaceholderInString($attribute)][$rule] ?? []);
    }

    /**
     * @param  string  $attribute
     * @param  mixed  $value
     * @param  Rule  $rule
     * @return void
     */
    protected function validateUsingCustomRule($attribute, $value, $rule)
    {
        $before = $this->messages->getMessages();

        parent::validateUsingCustomRule($attribute, $value, $rule);

        $this->remember($before, $rule instanceof InvokableValidationRule ? $rule->invokable()::class : $rule::class, []);
    }

    /**
     * @param  array<string, array<int, mixed>>  $before
     * @param  array<int, mixed>  $parameters
     */
    private function remember(array $before, string $rule, array $parameters): void
    {
        foreach ($this->messages->getMessages() as $field => $messages) {
            foreach (array_slice($messages, count($before[$field] ?? [])) as $message) {
                $this->rememberOne($field, $message, ['rule' => $rule, 'parameters' => $parameters]);
            }
        }
    }

    /**
     * @param  mixed  $message  a sentence or code; a rule may also add [code, params], which needs no source
     * @param  array{rule: string, parameters: array<int, mixed>}  $source
     */
    private function rememberOne(string $field, mixed $message, array $source): void
    {
        if (is_string($message)) {
            // First one wins, as in the MessageBag, which drops repeated messages.
            $this->sources[$field][$message] ??= $source;
        }
    }
}
