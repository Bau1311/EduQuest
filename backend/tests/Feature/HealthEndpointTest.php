<?php

declare(strict_types=1);

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use RuntimeException;
use Tests\TestCase;

class HealthEndpointTest extends TestCase
{
    use RefreshDatabase;

    public function test_api_v1_health_endpoint_returns_ok(): void
    {
        $response = $this->getJson('/api/v1/health');

        $response
            ->assertStatus(200)
            ->assertJson([
                'data' => [
                    'status' => 'ok',
                    'service' => 'eduquest-api',
                ],
            ]);
    }

    public function test_api_v1_readiness_endpoint_checks_database_and_handles_failure_safely(): void
    {
        $this->getJson('/api/v1/health/ready')
            ->assertStatus(200)
            ->assertJson([
                'data' => [
                    'status' => 'ready',
                    'database' => 'ok',
                ],
            ]);

        DB::shouldReceive('select')
            ->once()
            ->with('SELECT 1')
            ->andThrow(new RuntimeException('Sensitive host=10.0.0.5 password=secret'));

        $failRes = $this->getJson('/api/v1/health/ready')
            ->assertStatus(503)
            ->assertJsonPath('error.code', 'SERVICE_UNAVAILABLE');

        $this->assertStringNotContainsString('10.0.0.5', $failRes->getContent());
        $this->assertStringNotContainsString('secret', $failRes->getContent());
    }
}
