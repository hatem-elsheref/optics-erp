<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Data;

/** A variant's own fields as sent. An update changes only those it carried. */
final readonly class VariantData
{
    /** What tells variants apart (`VariantSignature`), per kind some of them. */
    public const ATTRIBUTES = [
        'color_name', 'color_code', 'eye_size', 'bridge', 'temple', 'sph', 'cyl', 'axis', 'add', 'bc', 'dia', 'variant_label',
    ];

    /** The attributes that can be changed afterwards on a frame. */
    public const FRAME = ['color_name', 'color_code', 'eye_size', 'bridge', 'temple'];

    /** All that can be changed afterwards, on a frame or (the size label) a solution or accessory. */
    public const EDITABLE = [...self::FRAME, 'variant_label'];

    /**
     * @param  array<string, mixed>  $values  validated, keyed by column, only those sent: ATTRIBUTES (powers as
     *                                        fixed-decimal strings), `price`, `reorder_point`, `barcode` (normalised)
     *                                        and, for an update, `archived`
     */
    public function __construct(public array $values) {}
}
