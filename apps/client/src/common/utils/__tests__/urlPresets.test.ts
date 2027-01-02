import { OntimeView, URLPreset } from 'ontime-types';
import { Path, resolvePath } from 'react-router';

import {
  arePathsEquivalent,
  generatePathFromPreset,
  generateUrlPresetOptions,
  parseUrlPresetPath,
  parseUrlPresetAlias,
  getRouteFromPreset,
  validateUrlPresetPath,
} from '../urlPresets';

describe('validateUrlPresetPaths()', () => {
  test.each([
    // no empty
    '',
    // no https, http or www
    'https://www.test.com',
    'http://www.test.com',
    'www.test.com',
    // no hostname
    'localhost/test',
    '127.0.0.1/test',
    '0.0.0.0/test',
    // no editor
    'editor',
    'editor?test',
  ])('flags known edge cases: %s', (t) => {
    expect(validateUrlPresetPath(t).isValid).toBeFalsy();
  });
});

describe('getRouteFromPreset()', () => {
  const presets: URLPreset[] = [
    {
      enabled: true,
      alias: 'demopage',
      target: OntimeView.Timer,
      search: 'user=guest',
      displayInNav: false,
      options: {},
    },
  ];
  const disabledPresets: URLPreset[] = [
    {
      enabled: false,
      alias: 'demopage',
      target: OntimeView.Timer,
      search: 'user=guest',
      options: {},
    },
  ];

  it('checks if the current location matches an enabled preset', () => {
    // we make the current location be the alias
    const location = resolvePath('demopage');
    expect(getRouteFromPreset(location, presets)).toStrictEqual('timer?user=guest&alias=demopage');
  });

  it.each(['/DEMOpage', '/client-hash/DEMOpage'])(
    'resolves mixed-case aliases at %s without changing feature params',
    (pathname) => {
      const location = resolvePath(`${pathname}?n=1&token=CaseSensitiveToken`);
      expect(getRouteFromPreset(location, presets)).toBe(
        'timer?user=guest&alias=demopage&n=1&token=CaseSensitiveToken',
      );
    },
  );

  it('checks if the current location matches an enabled preset target', () => {
    const location = resolvePath('/timer');
    expect(getRouteFromPreset(location, presets)).toStrictEqual('timer?user=guest&alias=demopage');
  });

  it.each(['/demopage?lang=de', '/timer?user=guest&lang=de&alias=demopage'])(
    'keeps the language of %s, and settles there',
    (url) => {
      const destination = 'timer?user=guest&lang=de&alias=demopage';
      expect(getRouteFromPreset(resolvePath(url), presets) ?? url.substring(1)).toBe(destination);
      expect(getRouteFromPreset(resolvePath(`/${destination}`), presets)).toBeNull();
    },
  );

  it('uses the language of the preset over the one in the url', () => {
    const [preset] = presets;
    expect(getRouteFromPreset(resolvePath('/demopage?lang=de'), [{ ...preset, search: 'lang=nl' }])).toBe(
      'timer?lang=nl&alias=demopage',
    );
  });

  it('does not redirect disabled presets', () => {
    const location = resolvePath('/demopage');
    expect(getRouteFromPreset(location, disabledPresets)).toBeNull();
  });

  it('returns null when already on a preset path', () => {
    const location = resolvePath('/preset/demopage');
    expect(getRouteFromPreset(location, presets)).toBeNull();
  });

  it('returns null if the current location is the exact match of an unwrapped alias', () => {
    // we make the current location be the alias
    const location = resolvePath('/timer?user=guest&alias=demopage');
    expect(getRouteFromPreset(location, presets)).toEqual(null);
  });

  it('returns a new destination if the current location is an out-of-date unwrapped alias', () => {
    // we make the current location be the alias
    const location = resolvePath('/timer?user=admin&alias=demopage');
    expect(getRouteFromPreset(location, presets)).toEqual('timer?user=guest&alias=demopage');
  });

  it('checks if the current location contains an unwrapped preset', () => {
    // we make the current location be the alias
    const location = resolvePath('/timer?user=guest&alias=demopage');
    expect(getRouteFromPreset(location, presets)).toEqual(null);
  });

  it('ignores a location that has no presets', () => {
    // we make the current location be the alias
    const location = resolvePath('/unknown');
    expect(getRouteFromPreset(location, presets)).toEqual(null);
  });

  describe('handle url sharing edge cases', () => {
    it('finds the correct preset when the url contains extra arguments', () => {
      const location = resolvePath('/demopage?n=1&token=123');
      expect(getRouteFromPreset(location, presets)?.startsWith('timer?user=guest&alias=demopage')).toBeTruthy();
    });

    it('appends the feature params to the alias', () => {
      const location = resolvePath('/demopage?n=1&token=123');
      expect(getRouteFromPreset(location, presets)).toBe('timer?user=guest&alias=demopage&n=1&token=123');
    });

    it('redirects stale unwrapped params back to the saved preset params while preserving feature params', () => {
      const location = resolvePath('/timer?user=admin&alias=demopage&n=1&token=123');
      expect(getRouteFromPreset(location, presets)).toBe('timer?user=guest&alias=demopage&n=1&token=123');
    });
  });

  it('opens a custom view in its preset, with the feature params', () => {
    const customViewPreset: URLPreset[] = [
      { enabled: true, alias: 'lobby', target: 'external/my-view', search: 'lang=en', displayInNav: true },
    ];
    const location = resolvePath('/lobby?n=1&token=123');
    expect(getRouteFromPreset(location, customViewPreset)).toBe('preset/lobby?n=1&token=123');
  });

  describe('cuesheet presets', () => {
    const cuesheetPreset: URLPreset[] = [
      {
        enabled: true,
        alias: 'cuesheet-4685d6',
        target: OntimeView.Cuesheet,
        search: '',
        displayInNav: false,
        options: {
          read: 'full',
          write: '-',
        },
      },
    ];
    const cuesheetPresetWithoutOptions: URLPreset[] = [
      {
        enabled: true,
        alias: 'cuesheet-basic',
        target: OntimeView.Cuesheet,
        search: '',
        displayInNav: false,
      },
    ];
    const cuesheetPresetWithNavLock: URLPreset[] = [
      {
        enabled: true,
        alias: 'cuesheet-locked',
        target: OntimeView.Cuesheet,
        search: 'n=1',
        displayInNav: false,
      },
    ];

    it('keeps cuesheet aliases masked when permissions are stored in preset options', () => {
      const location = resolvePath('/cuesheet-4685d6');
      expect(getRouteFromPreset(location, cuesheetPreset)).toBe('preset/cuesheet-4685d6');
    });

    it('preserves feature params when redirecting masked cuesheet aliases', () => {
      const location = resolvePath('/cuesheet-4685d6?n=1&token=123&rundown=project.day-2');
      expect(getRouteFromPreset(location, cuesheetPreset)).toBe(
        'preset/cuesheet-4685d6?n=1&token=123&rundown=project.day-2',
      );
    });

    it('keeps cuesheet aliases masked even when preset options are absent', () => {
      const location = resolvePath('/cuesheet-basic');
      expect(getRouteFromPreset(location, cuesheetPresetWithoutOptions)).toBe('preset/cuesheet-basic');
    });

    it('applies navigation lock from preset search params when alias is opened', () => {
      const location = resolvePath('/cuesheet-locked');
      expect(getRouteFromPreset(location, cuesheetPresetWithNavLock)).toBe('preset/cuesheet-locked?n=1');
    });
  });
});

describe('generatePathFromPreset()', () => {
  test.each([
    ['timer', 'user=guest', 'demopage', false, 'timer?user=guest&alias=demopage'],
    ['timer', 'user=admin', 'demopage', false, 'timer?user=admin&alias=demopage'],
  ])('generates a path from a preset: %s', (target, search, alias, locked, expected) => {
    expect(generatePathFromPreset(target, search, alias, locked, null)).toEqual(expected);
  });

  test('appends the feature params to the alias', () => {
    expect(generatePathFromPreset('timer', 'user=guest', 'demopage', true, '123')).toBe(
      'timer?user=guest&alias=demopage&n=1&token=123',
    );
  });
});

describe('arePathsEquivalent()', () => {
  it('checks whether the paths match', () => {
    expect(arePathsEquivalent('demopage', 'timer')).toBeFalsy();
    expect(arePathsEquivalent('timer', 'timer')).toBeTruthy();
    expect(arePathsEquivalent('timer?user=guest', 'timer?user=guest')).toBeTruthy();
  });

  it('checks whether the params match', () => {
    expect(arePathsEquivalent('timer?test=a', 'timer?test=b')).toBeFalsy();
    expect(arePathsEquivalent('timer?test=a', 'timer?test=a')).toBeTruthy();
  });

  it('checks whether we are in a locked preset', () => {
    expect(arePathsEquivalent('preset/minimal', 'preset/minimal?test=b')).toBeTruthy();
  });

  it('distinguishes preset paths with different lock or token params', () => {
    expect(arePathsEquivalent('preset/minimal', 'preset/minimal?n=1')).toBeFalsy();
    expect(arePathsEquivalent('preset/minimal?n=1', 'preset/minimal?n=1')).toBeTruthy();
    expect(arePathsEquivalent('preset/minimal', 'preset/minimal?token=abc')).toBeFalsy();
    expect(arePathsEquivalent('preset/minimal?n=1&token=abc', 'preset/minimal?n=1')).toBeFalsy();
    expect(arePathsEquivalent('preset/minimal?n=1&token=abc', 'preset/minimal?n=1&token=abc')).toBeTruthy();
  });

  it('considers edge cases for the url sharing feature', () => {
    expect(arePathsEquivalent('timer?test=a&n=1=token=123', 'timer?test=b')).toBeFalsy();
    expect(arePathsEquivalent('timer?test=a&n=1=token=123', 'timer?test=a')).toBeTruthy();
  });
});

describe('generateUrlPresetOptions', () => {
  it('keeps the token of a pasted link out of the preset', () => {
    const preset = generateUrlPresetOptions('test', 'https://cloud.getontime.no/timer?user=guest&token=secret');
    expect(preset.search).toBe('user=guest');
    expect(JSON.stringify(preset)).not.toContain('secret');
  });

  it('leaves out the rundown of a pasted cuesheet address, which the preset would not open', () => {
    const preset = generateUrlPresetOptions('test', 'http://localhost:4001/cuesheet?rundown=project.day2');
    expect(preset.search).toBe('');
  });

  it.each(['http://localhost:4001', 'https://cloud.getontime.no/client-hash'])(
    'targets a custom view from its link at %s, without the token it carries',
    (address) => {
      const preset = generateUrlPresetOptions('test', `${address}/external/my-view/?lang=en&token=secret`);
      expect(preset).toMatchObject({ target: 'external/my-view', search: 'lang=en' });
    },
  );

  it('targets a custom view from the link to its file', () => {
    const preset = generateUrlPresetOptions('test', 'http://localhost:4001/external/my-view/index.html');
    expect(preset.target).toBe('external/my-view');
  });

  it.each([
    [
      'cloud URL without protocol',
      'test',
      'www.getontime.no/timer?param1=value1&param2=value2',
      {
        alias: 'test',
        target: 'timer',
        search: 'param1=value1&param2=value2',
        enabled: true,
        displayInNav: false,
      },
    ],
    [
      'cloud URL',
      'test',
      'https://cloud.getontime.no/timer?param1=value1&param2=value2',
      {
        alias: 'test',
        target: 'timer',
        search: 'param1=value1&param2=value2',
        enabled: true,
        displayInNav: false,
      },
    ],
    [
      'local URL',
      'test',
      'http://localhost:4001/timer?param1=value1&param2=value2',
      {
        alias: 'test',
        target: 'timer',
        search: 'param1=value1&param2=value2',
        enabled: true,
        displayInNav: false,
      },
    ],
    [
      'IP-based URL',
      'test',
      'http://192.168.0.1:4001/timer?param1=value1&param2=value2',
      {
        alias: 'test',
        target: 'timer',
        search: 'param1=value1&param2=value2',
        enabled: true,
        displayInNav: false,
      },
    ],
    [
      'URL with an access token',
      'test',
      'https://cloud.getontime.no/timer?token=secret&param1=value1',
      {
        alias: 'test',
        target: 'timer',
        search: 'param1=value1',
        enabled: true,
        displayInNav: false,
      },
    ],
  ])('should generate URL preset options for %s', (_description, alias, url, expected) => {
    expect(generateUrlPresetOptions(alias, url)).toStrictEqual(expected);
  });

  it('throws on invalid URL', () => {
    expect(() => generateUrlPresetOptions('test', 'invalid-url')).toThrow('Invalid target view:');
  });

  it('throws on invalid route', () => {
    expect(() => generateUrlPresetOptions('test', 'www.getontime.no/somethingelse/')).toThrow('Invalid target view:');
  });
});

describe('parseUrlPresetPath()', () => {
  test.each([
    [resolvePath('http://localhost:4001/timer'), 'timer'],
    [resolvePath('http://192.168.0.1:654321/minimal'), 'minimal'],
    [resolvePath('https://user-hosted.io/cuesheet'), 'cuesheet'],
    [resolvePath('https://cloud.getontime.no/team-hash/op'), 'op'],
    [resolvePath('https://cloud.getontime.no/team-hash/backstage/?params-with-slash=true'), 'backstage'],
    [resolvePath('https://cloud.getontime.no/team-hash/timeline?params-are-ignored=true'), 'timeline'],
  ])('resolves the current: %s', (location, expected) => {
    expect(parseUrlPresetPath((location as Path).pathname).path).toEqual(expected);
  });
});

it.each(['/preset/STAGE', '/PRESET/STAGE', '/preset/%53TAGE'])(
  'parses canonical aliases at %s while preserving other URL values',
  (pathname) => {
    const location = resolvePath(`${pathname}?alias=STAGE&token=SecretToken&title=MainStage`);
    const parsed = parseUrlPresetPath(location.pathname);

    expect(parsed.path).toBe('stage');
    expect(parsed.isPresetPath).toBe(true);
    expect(parseUrlPresetAlias(new URLSearchParams(location.search).get('alias'))).toBe('stage');
    expect(location.pathname).toBe(pathname);
    expect(location.search).toBe('?alias=STAGE&token=SecretToken&title=MainStage');
  },
);
