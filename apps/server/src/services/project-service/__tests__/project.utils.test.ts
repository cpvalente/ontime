import { appendToNameOnce, isNameTaken, normaliseName, uniqueName } from '../project.utils.js';

describe('normaliseName()', () => {
  it('composes the name (NFC) so it compares equal however it was typed', () => {
    expect(normaliseName('cafe\u0301')).toBe('caf\u00e9');
  });

  it('turns control characters and runs of whitespace into one space, and trims', () => {
    expect(normaliseName('  a\u0000b\t\n c  ')).toBe('a b c');
  });

  it('cuts a name to 100 characters', () => {
    expect(normaliseName('a'.repeat(150))).toHaveLength(100);
  });

  it('does not cut an emoji in half, which would break the download of the project', () => {
    const name = normaliseName(`a${'🎬'.repeat(60)}`);
    expect(name).toBe(`a${'🎬'.repeat(49)}`);
    expect(() => encodeURIComponent(name)).not.toThrow();
  });

  it('answers untitled for an empty name, whitespace or a value which is not a string', () => {
    expect(normaliseName('')).toBe('untitled');
    expect(normaliseName(' \u0000 ')).toBe('untitled');
    expect(normaliseName(undefined)).toBe('untitled');
    expect(normaliseName(5)).toBe('untitled');
  });
});

describe('isNameTaken()', () => {
  it('finds a name whatever its case', () => {
    expect(isNameTaken('SHOW', ['other', 'show'])).toBe(true);
    expect(isNameTaken('show 2', ['show'])).toBe(false);
  });
});

describe('uniqueName()', () => {
  it('keeps a name which is free', () => {
    expect(uniqueName('show', ['other'])).toBe('show');
  });

  it('numbers a taken name, whatever the case', () => {
    expect(uniqueName('Show', ['show'])).toBe('Show (1)');
  });

  it('takes the first free number', () => {
    expect(uniqueName('show', ['show', 'show (1)', 'show (3)'])).toBe('show (2)');
  });

  it('counts on from the number a name has', () => {
    expect(uniqueName('show (1)', ['show (1)'])).toBe('show (2)');
    expect(uniqueName('show (890)', ['show (890)'])).toBe('show (891)');
  });

  it('uniqueName keeps a numbered name within 100 characters', () => {
    const long = 'a'.repeat(100);

    const result = uniqueName(long, [long]);

    expect(result).toHaveLength(100);
    expect(result.endsWith(' (1)')).toBe(true);
    expect(uniqueName(result, [long, result])).toHaveLength(100);
  });

  it('does not count on from a number too large to count from', () => {
    const name = 'show (20261221143000123)';
    expect(uniqueName(name, [name, `${name} (1)`])).toBe(`${name} (2)`);
  });

  it('does not take a dot for an extension, or a number without a space for a count', () => {
    expect(uniqueName('show v1.2', ['show v1.2'])).toBe('show v1.2 (1)');
    expect(uniqueName('show(1)', ['show(1)'])).toBe('show(1) (1)');
  });
});

describe('appendToNameOnce()', () => {
  const suffix = '(recovered)';

  it('appends the suffix to a plain name', () => {
    expect(appendToNameOnce('show', suffix)).toBe('show (recovered)');
  });

  it('keeps a single suffix on a name which has it', () => {
    expect(appendToNameOnce('show (recovered)', suffix)).toBe('show (recovered)');
  });

  it('keeps a single suffix on a name with a uniqueness number', () => {
    expect(appendToNameOnce('show (recovered) (2)', suffix)).toBe('show (recovered)');
  });

  it('collapses repeated suffixes', () => {
    expect(appendToNameOnce('show (recovered) (recovered)', suffix)).toBe('show (recovered)');
  });

  it('keeps the number of a name which is not a recovered one', () => {
    expect(appendToNameOnce('show (1)', suffix)).toBe('show (1) (recovered)');
  });

  it('appends to a name which merely contains the word, or has a dot', () => {
    expect(appendToNameOnce('recovered show', suffix)).toBe('recovered show (recovered)');
    expect(appendToNameOnce('show (recovered) cut', suffix)).toBe('show (recovered) cut (recovered)');
    expect(appendToNameOnce('show v1.2', suffix)).toBe('show v1.2 (recovered)');
  });
});
