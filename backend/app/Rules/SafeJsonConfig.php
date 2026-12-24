<?php

declare(strict_types=1);

namespace App\Rules;

use Closure;
use Illuminate\Contracts\Validation\ValidationRule;

class SafeJsonConfig implements ValidationRule
{
    public function __construct(
        private readonly int $maxBytes = 16384,
        private readonly int $maxDepth = 4,
    ) {}

    public function validate(string $attribute, mixed $value, Closure $fail): void
    {
        if (! is_array($value)) {
            $fail("The {$attribute} must be a valid JSON object or array.");

            return;
        }

        $encoded = json_encode($value);
        if ($encoded === false || strlen($encoded) > $this->maxBytes) {
            $fail("The {$attribute} exceeds the maximum allowed size of {$this->maxBytes} bytes.");

            return;
        }

        if ($this->measureDepth($value) > $this->maxDepth) {
            $fail("The {$attribute} exceeds the maximum nesting depth of {$this->maxDepth}.");

            return;
        }

        if ($this->containsUnsafeContent($value)) {
            $fail("The {$attribute} contains prohibited script or executable content.");
        }
    }

    private function measureDepth(array $data, int $current = 1): int
    {
        $max = $current;
        foreach ($data as $item) {
            if (is_array($item)) {
                $max = max($max, $this->measureDepth($item, $current + 1));
            }
        }

        return $max;
    }

    private function containsUnsafeContent(mixed $value): bool
    {
        if (is_string($value)) {
            return (bool) preg_match('/<\s*script|javascript:|on(?:error|load|click|mouseover)\s*=/i', $value);
        }

        if (is_array($value)) {
            foreach ($value as $key => $item) {
                if (is_string($key) && $this->containsUnsafeContent($key)) {
                    return true;
                }
                if ($this->containsUnsafeContent($item)) {
                    return true;
                }
            }
        }

        return false;
    }
}
