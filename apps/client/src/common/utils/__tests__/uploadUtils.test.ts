import { describe, expect, it } from 'vitest';

import { removeFileExtension, validateLogo } from '../uploadUtils';

describe('removeFileExtension()', () => {
  it('removes a trailing extension', () => {
    expect(removeFileExtension('show.xlsx')).toBe('show');
  });

  it('only removes the last extension', () => {
    expect(removeFileExtension('my.show.xlsx')).toBe('my.show');
  });

  it('returns the name unchanged when there is no extension', () => {
    expect(removeFileExtension('rundown')).toBe('rundown');
  });

  it('does not treat a leading dot as an extension', () => {
    expect(removeFileExtension('.gitignore')).toBe('.gitignore');
  });

  it('handles an empty string', () => {
    expect(removeFileExtension('')).toBe('');
  });
});

describe('validateLogo()', () => {
  const file = (name: string) => new File(['image'], name);

  it.each(['logo.png', 'LOGO.JPG', 'a.jpeg', 'a.gif', 'a.webp', 'a.svg'])('accepts %s', (name) => {
    expect(() => validateLogo(file(name))).not.toThrow();
  });

  it.each(['logo.avif', 'logo.bmp', 'logo.heic', 'logo'])('refuses an unsupported image type: %s', (name) => {
    expect(() => validateLogo(file(name))).toThrow('Use a PNG, JPG, GIF, WebP or SVG image');
  });
});
