<?php

declare(strict_types=1);

use App\Shared\Text\ArabicSearch;

it('folds what people type differently', function (string $text, string $expected) {
    expect(ArabicSearch::normalise($text))->toBe($expected);
})->with([
    ['أحمد', 'احمد'],
    ['إيمان', 'ايمان'],
    ['آمال', 'امال'],
    ['ٱلله', 'الله'],
    ['فاطمة', 'فاطمه'],
    ['علىُ', 'علي'],
    ['مؤمن', 'مومن'],
    ['وائل', 'وايل'],
    ['أحـمد', 'احمد'],
    ["مُحَمَّدٌ\u{0652}\u{064B}", 'محمد'],
    ['  Sara  HASSAN ', 'sara hassan'],
    ["منى\t\u{00A0}سمير", 'مني سمير'],
    ['', ''],
]);
