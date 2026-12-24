<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Enums\ChallengeStatus;
use App\Enums\ChallengeType;
use App\Enums\GameObjectType;
use App\Rules\SafeJsonConfig;
use PHPUnit\Framework\TestCase;

class SafeJsonConfigTest extends TestCase
{
    public function test_enum_values_are_consistent(): void
    {
        $this->assertContains('door', GameObjectType::values());
        $this->assertContains('multiple_choice', ChallengeType::values());
        $this->assertSame(['active', 'inactive'], ChallengeStatus::values());
    }

    public function test_safe_json_config_accepts_valid_bounded_payload(): void
    {
        $rule = new SafeJsonConfig;
        $failed = false;

        $rule->validate('config', [
            'prompt' => 'What is 2 + 2?',
            'options' => ['3', '4', '5'],
        ], function () use (&$failed): void {
            $failed = true;
        });

        $this->assertFalse($failed);
    }

    public function test_safe_json_config_rejects_oversized_deep_and_script_payloads(): void
    {
        $rule = new SafeJsonConfig(maxBytes: 256, maxDepth: 3);

        // Oversized
        $oversizedFail = false;
        $rule->validate('config', ['text' => str_repeat('a', 300)], function () use (&$oversizedFail): void {
            $oversizedFail = true;
        });
        $this->assertTrue($oversizedFail);

        // Too deep (depth 4 > maxDepth 3)
        $deepFail = false;
        $rule->validate('config', ['a' => ['b' => ['c' => ['d' => 1]]]], function () use (&$deepFail): void {
            $deepFail = true;
        });
        $this->assertTrue($deepFail);

        // Script injection
        $scriptFail = false;
        $rule->validate('config', ['html' => '<script>alert(1)</script>'], function () use (&$scriptFail): void {
            $scriptFail = true;
        });
        $this->assertTrue($scriptFail);
    }

    public function test_safe_json_config_rejects_event_handler_attributes(): void
    {
        $rule = new SafeJsonConfig;
        $failed = false;

        $rule->validate('config', ['label' => '<img src=x onerror=alert(1)>'], function () use (&$failed): void {
            $failed = true;
        });

        $this->assertTrue($failed);
    }
}
