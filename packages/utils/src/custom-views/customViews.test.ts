import { isCustomViewTarget, isValidCustomViewSlug } from './customViews.js';

describe('isValidCustomViewSlug()', () => {
  it('accepts valid slugs', () => {
    expect(isValidCustomViewSlug('a')).toBe(true);
    expect(isValidCustomViewSlug('my-view-1')).toBe(true);
    expect(isValidCustomViewSlug('example123')).toBe(true);
  });

  it('rejects empty or too long', () => {
    expect(isValidCustomViewSlug('')).toBe(false);
    expect(isValidCustomViewSlug('a'.repeat(64))).toBe(false);
  });

  it('rejects invalid characters', () => {
    expect(isValidCustomViewSlug('Hello')).toBe(false);
    expect(isValidCustomViewSlug('my_view')).toBe(false);
    expect(isValidCustomViewSlug('my view')).toBe(false);
    expect(isValidCustomViewSlug('../escape')).toBe(false);
  });

  it('rejects leading or trailing hyphens', () => {
    expect(isValidCustomViewSlug('-start')).toBe(false);
    expect(isValidCustomViewSlug('end-')).toBe(false);
  });
});

test.each([
  ['external/my-view', true],
  // a project file may hold anything, and the name becomes part of an address
  ['external/../data', false],
  ['external/', false],
  ['my-view', false],
  ['timer', false],
])('isCustomViewTarget(%s) is %s', (target, expected) => {
  expect(isCustomViewTarget(target)).toBe(expected);
});
