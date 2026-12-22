import { describe, expect, it } from 'vitest';

import { removeFileExtension, validateExportedProject, validateLogo, validateProjectFile } from '../uploadUtils';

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

describe('validateExportedProject() and validateProjectFile()', () => {
  const file = (name: string, size = 10) => new File([new Uint8Array(size)], name);

  it('take the file each is for, whatever the case of its extension', () => {
    expect(() => validateExportedProject(file('show.ontime'))).not.toThrow();
    expect(() => validateExportedProject(file('Show.ONTIME'))).not.toThrow();
    expect(() => validateProjectFile(file('show.json'))).not.toThrow();
    expect(() => validateProjectFile(file('Show.JSON'))).not.toThrow();
  });

  it('say which file to use instead of another kind', () => {
    expect(() => validateExportedProject(file('show.zip'))).toThrow('(.ontime)');
    expect(() => validateProjectFile(file('show.ontime'))).toThrow('Use a project file (.json)');
  });

  it('refuse a file which is empty or too large', () => {
    expect(() => validateExportedProject(file('show.ontime', 0))).toThrow('File is empty');
    expect(() => validateProjectFile(file('show.json', 11_000_000))).toThrow('10MB');
  });
});
