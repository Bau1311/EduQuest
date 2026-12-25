const MAX_JSON_BYTES = 16384;
const MAX_JSON_DEPTH = 4;
const UNSAFE_PATTERN = /<\s*script|javascript:|on(?:error|load|click|mouseover)\s*=/i;

export type JsonValidationResult<Value extends OpaqueJson = Record<string, unknown>> =
  | { valid: true; parsed: Value | null; error: null }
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

function validateDocument<Value extends OpaqueJson>(
  raw: string,
  allowEmpty: boolean,
  accepts: (value: unknown) => value is Value,
  shapeError: string,
): JsonValidationResult<Value> {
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

  if (!accepts(parsed)) {
    return { valid: false, parsed: null, error: shapeError };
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

  return { valid: true, parsed, error: null };
}
import type { OpaqueJson } from '../types/api';


function isJsonObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function validateJsonConfigText(raw: string, allowEmpty = true): JsonValidationResult {
  return validateDocument(raw, allowEmpty, isJsonObject, 'Configuration must be a JSON object.');
}

/** Room and object resources accept opaque JSON objects, arrays, and null. */
export function validateOpaqueJson(raw: string): JsonValidationResult<OpaqueJson> {
  return validateDocument(
    raw.trim() === 'null' ? '' : raw,
    true,
    (value): value is OpaqueJson => isJsonObject(value) || Array.isArray(value),
    'Enter a JSON object, array, or null.',
  );
}

export function formatOpaqueJson(value: OpaqueJson | null): string {
  return JSON.stringify(value ?? null, null, 2);
}
