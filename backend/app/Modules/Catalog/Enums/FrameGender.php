<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Enums;

/** Who a frame is made for. */
enum FrameGender: string
{
    case Men = 'men';
    case Women = 'women';
    case Unisex = 'unisex';
    case Kids = 'kids';
}
