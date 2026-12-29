<?php

declare(strict_types=1);

namespace App\Modules\Stock\Requests;

use App\Modules\Stock\Data\LevelData;
use App\Modules\Stock\Models\StockLevel;
use Illuminate\Foundation\Http\FormRequest;

/** The current branch's shelf and reorder point for a variant. A key left out stays as it is; null clears it. */
final class UpdateStockLevelRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('update', StockLevel::class);
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        return [
            'location' => ['nullable', 'string', 'max:40'],
            'reorder_point' => ['nullable', 'integer', 'min:0', 'max:1000000'],
        ];
    }

    public function levelData(): LevelData
    {
        $values = $this->validated();

        return new LevelData(
            $values['location'] ?? null,
            isset($values['reorder_point']) ? (int) $values['reorder_point'] : null,
            array_keys($values),
        );
    }
}
