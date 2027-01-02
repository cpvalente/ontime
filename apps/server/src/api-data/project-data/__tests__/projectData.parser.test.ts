import { isLogoName, parseProjectData } from '../projectData.parser.js';

describe('parseProjectData()', () => {
  it('returns an a base model if nothing is given', () => {
    const errorEmitter = vi.fn();
    const result = parseProjectData({}, errorEmitter);
    expect(result).toBeTypeOf('object');
    expect(errorEmitter).toHaveBeenCalledOnce();
  });

  it('sanitises malformed custom project data', () => {
    const errorEmitter = vi.fn();
    const result = parseProjectData(
      {
        project: {
          title: 'Demo',
          description: '',
          url: '',
          info: '',
          logo: null,
          // @ts-expect-error -- checking malformed data
          custom: '{"networkInterfaces":[{"name":"localhost","address":"127.0.0.1"}]}',
        },
      },
      errorEmitter,
    );

    expect(result.custom).toEqual([]);
    expect(errorEmitter).toHaveBeenCalledWith('Project custom data is invalid, using defaults');
  });
});

describe('isLogoName()', () => {
  it.each(['logo.png', 'a1b2c3.webp', 'my logo (1).svg'])('accepts the file name %s', (name) => {
    expect(isLogoName(name)).toBe(true);
  });

  it.each([
    '',
    '.',
    '..',
    '.hidden.png',
    '../logo.png',
    '..\\logo.png',
    'assets/logo.png',
    '/etc/passwd',
    'C:\\logo.png',
    'a/../../b.png',
    'logo\0.png',
    null,
    undefined,
    42,
  ])('refuses %j', (name) => {
    expect(isLogoName(name)).toBe(false);
  });
});

describe('parseProjectData() logo', () => {
  const parseLogo = (logo: unknown) =>
    parseProjectData({ project: { title: '', description: '', url: '', info: '', custom: [], logo } as never }).logo;

  it('keeps a file name', () => {
    expect(parseLogo('abc.png')).toBe('abc.png');
  });

  it.each(['../../secret.png', 'sub/logo.png', '..', '.env'])('clears %s', (logo) => {
    expect(parseLogo(logo)).toBeNull();
  });
});
