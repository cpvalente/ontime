import type { CustomViewTarget } from 'ontime-types';

const allowedSlugChars = /^[a-z0-9-]+$/;
export function isValidCustomViewSlug(slug: string): boolean {
  if (typeof slug !== 'string') return false;
  if (slug.length < 1 || slug.length > 63) return false;
  if (!allowedSlugChars.test(slug)) return false;
  if (slug.startsWith('-') || slug.endsWith('-')) return false;
  return true;
}

const customViewTargetPrefix = 'external/';

export function isCustomViewTarget(target: string): target is CustomViewTarget {
  return target.startsWith(customViewTargetPrefix) && isValidCustomViewSlug(getCustomViewSlug(target));
}

/** The name of the view a preset opens, its target is external/<name> */
export function getCustomViewSlug(target: string): string {
  return target.slice(customViewTargetPrefix.length);
}
