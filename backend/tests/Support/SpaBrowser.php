<?php

declare(strict_types=1);

namespace Tests\Support;

use Illuminate\Testing\TestResponse;
use Symfony\Component\HttpFoundation\Response;
use Tests\TestCase;

/**
 * The SPA in a browser: one cookie jar, a Referer of its own origin, and the XSRF-TOKEN cookie echoed back as a header.
 * The test application lives for many requests, so what would not survive one request in PHP-FPM is forgotten first.
 */
final class SpaBrowser
{
    /** @var array<string, string> as the browser holds them: still encrypted */
    public array $cookies = [];

    public function __construct(private readonly TestCase $test, private readonly string $origin) {}

    /**
     * @param  array<string, mixed>  $data
     * @param  array<string, string>  $server  extra or replaced server variables
     * @return TestResponse<Response>
     */
    public function send(string $method, string $path, array $data = [], array $server = []): TestResponse
    {
        self::forgetRequestState();

        $server += [
            'HTTP_ACCEPT' => 'application/json',
            'CONTENT_TYPE' => 'application/json',
            'HTTP_REFERER' => $this->origin.'/',
        ];

        if (isset($this->cookies['XSRF-TOKEN'])) {
            $server += ['HTTP_X_XSRF_TOKEN' => $this->cookies['XSRF-TOKEN']];
        }

        $body = json_encode($data, JSON_THROW_ON_ERROR);
        $response = $this->test->call($method, $this->origin.$path, [], $this->cookies, [], $server, $body);

        foreach ($response->headers->getCookies() as $cookie) {
            if ($cookie->isCleared()) {
                unset($this->cookies[$cookie->getName()]);
            } else {
                $this->cookies[$cookie->getName()] = (string) $cookie->getValue();
            }
        }

        return $response;
    }

    public static function forgetRequestState(): void
    {
        app('auth')->forgetGuards();
        // A singleton holding the default guard; the session handler asks it who the row belongs to.
        app()->forgetInstance('auth.driver');
        app('auth')->shouldUse('web');
        app('session')->forgetDrivers();
        app()->forgetInstance('session.store');
        app('cookie')->flushQueuedCookies();
        app()->forgetScopedInstances();
    }
}
