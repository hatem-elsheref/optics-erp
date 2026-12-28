<?php

declare(strict_types=1);

namespace App\Modules\Prescriptions\Support;

/** What will be stored for an upload: its bytes after cleaning, their type, and the name to show. */
final readonly class PreparedFile
{
    public function __construct(
        public string $contents,
        public string $mime,
        public string $extension,
        public string $name,
    ) {}
}
