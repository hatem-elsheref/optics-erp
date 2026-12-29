<?php

declare(strict_types=1);

namespace App\Modules\Stock\Requests;

use App\Modules\Stock\Data\LevelData;
use App\Modules\Stock\Models\StockLevel;
use App\Shared\Phone\Phone;
use Illuminate\Foundation\Http\FormRequest;

/** The current branch's shelf and reorder point for a variant. A key left out stays as it is; null clears it. */
final class UpdateStockLevelRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('update', StockLevel::class);
    }

    /** A shelf's digits are kept as 0 to 9, so it is found however they are typed. */
    protected function prepareForValidation(): void
    {
        if (is_string($this->input('location'))) {
            $this->merge(['location' => Phone::asciiDigits($this->input('location'))]);
        }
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
