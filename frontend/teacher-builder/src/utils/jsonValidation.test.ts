import { describe, expect, it } from 'vitest';
import { validateJsonConfigText } from './jsonValidation';

describe('validateJsonConfigText', () => {
  it('accepts valid bounded JSON object', () => {
    const res = validateJsonConfigText('{"locked": true, "hint": "Look under the rug"}');
    expect(res.valid).toBe(true);
    expect(res.parsed).toEqual({ locked: true, hint: 'Look under the rug' });
  });

  it('rejects invalid JSON, arrays, oversized payloads, deep nesting, and scripts', () => {
    expect(validateJsonConfigText('{bad json').valid).toBe(false);
    expect(validateJsonConfigText('[1, 2, 3]').valid).toBe(false);
    expect(validateJsonConfigText(JSON.stringify({ big: 'a'.repeat(17000) })).valid).toBe(false);
    expect(validateJsonConfigText(JSON.stringify({ a: { b: { c: { d: { e: 1 } } } } })).valid).toBe(false);
    expect(validateJsonConfigText(JSON.stringify({ html: '<script>alert(1)</script>' })).valid).toBe(false);
    expect(validateJsonConfigText(JSON.stringify({ img: '<img onerror=alert(1)>' })).valid).toBe(false);
  });
});
