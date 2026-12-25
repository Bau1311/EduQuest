/**
 * Deep-clone plain data structures (objects, arrays, Dates, Maps, Sets, RegExps)
 * without JSON serialization loss and without sharing mutable nested references.
 */
export function deepClone<T>(value: T, seen = new WeakMap<object, unknown>()): T {
  if (value === null || typeof value !== 'object') {
    return value;
  }

  if (seen.has(value as object)) {
    return seen.get(value as object) as T;
  }

  if (value instanceof Date) {
    return new Date(value.getTime()) as unknown as T;
  }

  if (value instanceof RegExp) {
    return new RegExp(value.source, value.flags) as unknown as T;
  }

  if (Array.isArray(value)) {
    const copy: unknown[] = [];
    seen.set(value, copy);
    for (let i = 0; i < value.length; i += 1) {
      copy[i] = deepClone(value[i], seen);
    }
    return copy as unknown as T;
  }

  if (value instanceof Set) {
    const copy = new Set<unknown>();
    seen.set(value, copy);
    value.forEach((item) => {
      copy.add(deepClone(item, seen));
    });
    return copy as unknown as T;
  }

  if (value instanceof Map) {
    const copy = new Map<unknown, unknown>();
    seen.set(value, copy);
    value.forEach((v, k) => {
      copy.set(deepClone(k, seen), deepClone(v, seen));
    });
    return copy as unknown as T;
  }

  const copy: Record<string, unknown> = {};
  seen.set(value as object, copy);
  for (const key of Object.keys(value as Record<string, unknown>)) {
    copy[key] = deepClone((value as Record<string, unknown>)[key], seen);
  }
  return copy as T;
}
