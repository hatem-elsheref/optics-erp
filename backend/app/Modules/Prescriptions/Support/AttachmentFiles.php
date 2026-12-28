<?php

declare(strict_types=1);

namespace App\Modules\Prescriptions\Support;

use App\Shared\Http\ApiError;
use Illuminate\Http\UploadedFile;
use Imagick;
use ImagickException;

/**
 * The kinds of file an attachment may be, and their cleaning. Images are decoded and written again by Imagick, turned
 * upright first, with every profile and comment stripped, so no EXIF (GPS, camera, owner) survives. HEIC from phones
 * becomes JPEG when this server's Imagick reads HEIC, else is refused (`heic_unsupported`). PDFs are kept as sent.
 */
final class AttachmentFiles
{
    /** Largest upload, in kilobytes (8 MB). */
    public const MAX_KB = 8192;

    /** Content types accepted, as the file's bytes say (finfo), never as the client claims. */
    public const MIMES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf'];

    /** Pixels an image may decode to (about 50 megapixels): a small file cannot blow up the server. */
    public const MAX_PIXELS = 50_000_000;

    private const READ_FORMATS = [
        'image/jpeg' => 'JPEG', 'image/png' => 'PNG', 'image/webp' => 'WEBP', 'image/heic' => 'HEIC', 'image/heif' => 'HEIF',
    ];

    private const IMAGE_FORMATS = [
        'image/jpeg' => ['JPEG', 'image/jpeg', 'jpg'],
        'image/png' => ['PNG', 'image/png', 'png'],
        'image/webp' => ['WEBP', 'image/webp', 'webp'],
        'image/heic' => ['JPEG', 'image/jpeg', 'jpg'],
        'image/heif' => ['JPEG', 'image/jpeg', 'jpg'],
    ];

    public function prepare(UploadedFile $file): PreparedFile
    {
        $mime = (string) $file->getMimeType();
        $name = self::displayName($file->getClientOriginalName());
        $contents = (string) file_get_contents($file->getRealPath());

        if ($mime === 'application/pdf') {
            return new PreparedFile($contents, $mime, 'pdf', $name);
        }

        if (in_array($mime, ['image/heic', 'image/heif'], true) && Imagick::queryFormats('HEI*') === []) {
            ApiError::make('file', 'heic_unsupported');
        }

        [$format, $storedMime, $extension] = self::IMAGE_FORMATS[$mime] ?? ApiError::make('file', 'mimetypes');

        $reencoded = self::reencode($contents, self::READ_FORMATS[$mime], $format);

        return new PreparedFile($reencoded, $storedMime, $extension, self::withExtension($name, $extension, $mime));
    }

    /** Read as the type its bytes were detected as, never as whatever Imagick guesses (no coder switching). */
    private static function reencode(string $contents, string $readFormat, string $format): string
    {
        try {
            $probe = new Imagick;
            $probe->setFormat($readFormat);
            $probe->pingImageBlob($contents);
            if ($probe->getImageWidth() * $probe->getImageHeight() > self::MAX_PIXELS) {
                ApiError::make('file', 'dimensions', ['max_pixels' => self::MAX_PIXELS]);
            }
            $probe->clear();

            $source = new Imagick;
            $source->setFormat($readFormat);
            $source->readImageBlob($contents);
            // One frame: an animated image keeps its first.
            $source->setFirstIterator();
            $image = $source->getImage();
            $source->clear();

            $image->autoOrient();
            $image->stripImage();
            $image->setImageFormat($format);
            if ($format === 'JPEG') {
                $image->setImageCompressionQuality(90);
            }

            $output = $image->getImageBlob();
            $image->clear();
        } catch (ImagickException) {
            ApiError::make('file', 'file_unreadable');
        }

        return $output !== '' ? $output : ApiError::make('file', 'file_unreadable');
    }

    /** The name as sent, without folders, control or format characters (U+202E would flip it), at most 255. */
    private static function displayName(string $name): string
    {
        $name = (string) preg_replace('/[\x00-\x1F\x7F\p{Cc}\p{Cf}]/u', '', basename(str_replace('\\', '/', $name)));

        return mb_substr(trim($name) === '' ? 'file' : trim($name), -255);
    }

    /** A converted HEIC is shown as the JPEG it became. */
    private static function withExtension(string $name, string $extension, string $mime): string
    {
        if (! in_array($mime, ['image/heic', 'image/heif'], true)) {
            return $name;
        }

        return mb_substr(pathinfo($name, PATHINFO_FILENAME).'.'.$extension, -255);
    }
}
