const MAX_JSON_BYTES = 16384;
const MAX_JSON_DEPTH = 4;
const UNSAFE_PATTERN = /<\s*script|javascript:|on(?:error|load|click|mouseover)\s*=/i;

export type JsonValidationResult =
  | { valid: true; parsed: Record<string, unknown> | null; error: null }
  | { valid: false; parsed: null; error: string };

function measureDepth(value: unknown, current = 1): number {
  if (typeof value !== 'object' || value === null) {
    return current - 1;
  }

  let max = current;
  const entries = Array.isArray(value) ? value : Object.values(value);
  for (const item of entries) {
    if (typeof item === 'object' && item !== null) {
      max = Math.max(max, measureDepth(item, current + 1));
    }
  }

  return max;
}

function containsUnsafeContent(value: unknown): boolean {
  if (typeof value === 'string') {
    return UNSAFE_PATTERN.test(value);
  }

  if (Array.isArray(value)) {
    return value.some((item) => containsUnsafeContent(item));
  }

  if (typeof value === 'object' && value !== null) {
    return Object.entries(value).some(
      ([k, v]) => containsUnsafeContent(k) || containsUnsafeContent(v),
    );
  }

  return false;
}

export function validateJsonConfigText(
  raw: string,
  allowEmpty = true,
): JsonValidationResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return allowEmpty
      ? { valid: true, parsed: null, error: null }
      : { valid: false, parsed: null, error: 'Configuration JSON is required.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return { valid: false, parsed: null, error: 'Invalid JSON syntax.' };
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return { valid: false, parsed: null, error: 'Configuration must be a JSON object.' };
  }

  const byteLength = new TextEncoder().encode(JSON.stringify(parsed)).length;
  if (byteLength > MAX_JSON_BYTES) {
    return {
      valid: false,
      parsed: null,
      error: `Configuration exceeds ${MAX_JSON_BYTES} bytes limit.`,
    };
  }

  if (measureDepth(parsed) > MAX_JSON_DEPTH) {
    return {
      valid: false,
      parsed: null,
      error: `Configuration exceeds maximum nesting depth of ${MAX_JSON_DEPTH}.`,
    };
  }

  if (containsUnsafeContent(parsed)) {
    return {
      valid: false,
      parsed: null,
      error: 'Configuration contains prohibited script or event handler content.',
    };
  }

  return { valid: true, parsed: parsed as Record<string, unknown>, error: null };
}
