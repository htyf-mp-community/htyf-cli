export const APP_NAME_PATTERN = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
export function validateAppName(value) {
  return typeof value === 'string' && value.length <= 64 && APP_NAME_PATTERN.test(value);
}

// Unicode letters/marks cover English, Simplified/Traditional Chinese and other scripts.
export function validateDisplayName(value) {
  return typeof value === 'string' && value === value.trim()
    && Array.from(value).length >= 2 && Array.from(value).length <= 40
    && /^[\p{L}\p{N}][\p{L}\p{M}\p{N} _-]*$/u.test(value);
}
