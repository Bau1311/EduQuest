import { vi } from './vi';

export { vi };

/** Interpolate `{key}` placeholders in a localized message template. */
export function tf(template: string, params: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    Object.prototype.hasOwnProperty.call(params, key) ? String(params[key]) : match,
  );
}
