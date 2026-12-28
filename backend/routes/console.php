<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// Never-linked prescription uploads (24 h) and removed attachments (30 days), in every shop.
Schedule::command('prescriptions:sweep-attachments')->hourly()->withoutOverlapping();
