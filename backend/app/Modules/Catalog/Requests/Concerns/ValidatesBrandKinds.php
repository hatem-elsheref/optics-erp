<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Requests\Concerns;

use App\Modules\Catalog\Enums\ProductKind;
use Illuminate\Validation\Rule;

trait ValidatesBrandKinds
{
    /**
     * At least one product kind, each once.
     *
     * @return array<string, list<mixed>>
     */
    private static function kindRules(): array
    {
        return [
            'kinds' => ['required', 'array', 'list'],
            'kinds.*' => ['distinct', Rule::in(array_column(ProductKind::cases(), 'value'))],
        ];
    }

    /** @return list<ProductKind> */
    private function kinds(): array
    {
        /** @var list<string> $kinds */
        $kinds = $this->validated('kinds');

        return array_map(ProductKind::from(...), $kinds);
    }
}
