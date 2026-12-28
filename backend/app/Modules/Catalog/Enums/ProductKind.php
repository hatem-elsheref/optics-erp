<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Enums;

/** What a product is; decides which attributes it and its variants have. */
enum ProductKind: string
{
    case Frame = 'frame';
    case Sunglasses = 'sunglasses';
    case SpectacleLens = 'spectacle_lens';
    case ContactLens = 'contact_lens';
    case Solution = 'solution';
    case Accessory = 'accessory';
}
