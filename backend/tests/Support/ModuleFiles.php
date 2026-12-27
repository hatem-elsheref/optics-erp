<?php

declare(strict_types=1);

namespace Tests\Support;

use Symfony\Component\Finder\Finder;
use Symfony\Component\Finder\SplFileInfo;

/**
 * The PHP files of app/Modules for the architecture tests. Finder alone throws while no directory matches.
 */
final class ModuleFiles
{
    /**
     * @param  string  $kind  a directory inside each module (e.g. "Actions"), or "" for the whole module
     * @return array<string, SplFileInfo> keyed by "Module/File.php" (or "Module/Dir/File.php" for the whole module)
     */
    public static function in(string $kind = '', string $module = '*'): array
    {
        $root = dirname(__DIR__, 2).'/app/Modules/';
        $files = [];

        foreach (glob($root.$module.($kind === '' ? '' : "/{$kind}"), GLOB_ONLYDIR) ?: [] as $directory) {
            $name = explode('/', substr($directory, strlen($root)))[0];

            foreach (Finder::create()->files()->in($directory)->name('*.php') as $file) {
                $files[$name.'/'.$file->getRelativePathname()] = $file;
            }
        }

        ksort($files);

        return $files;
    }
}
