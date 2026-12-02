import { TimerLifeCycle } from 'ontime-types';

import { automationSchema, automationSettingsSchema, parseOutput } from '../automation.validation.js';

describe('automationSchema', () => {
  const automation = {
    title: 'QLab: GO',
    triggers: [{ cycle: TimerLifeCycle.onStart, skipOnResume: false }],
    filter: { type: 'local', filter: { rule: 'all', conditions: [] } },
    action: { type: 'local', outputs: [] },
  };

  it('keeps the recipe an automation was made from, and leaves it out when there is none', () => {
    const recipe = { id: 'qlab-go', values: { host: '127.0.0.1', port: '53000' } };

    expect(automationSchema.parse({ ...automation, recipe })).toStrictEqual({ ...automation, recipe });
    expect(automationSchema.parse(automation)).not.toHaveProperty('recipe');
    const numberValue = { ...automation, recipe: { id: 'qlab-go', values: { port: 53000 } } };
    expect(automationSchema.safeParse(numberValue).success).toBe(false);
  });

  it('cleans up the outputs it keeps', () => {
    const output = { type: 'osc', targetIP: ' 127.0.0.1 ', targetPort: 53000, address: '/test', args: '' };

    const withOutput = (outputs: object[]) => ({ ...automation, action: { type: 'local', outputs } });

    expect(automationSchema.parse(withOutput([output])).action).toStrictEqual({
      type: 'local',
      outputs: [{ ...output, targetIP: '127.0.0.1' }],
    });
    expect(automationSchema.safeParse(withOutput([{ ...output, targetPort: 0 }])).success).toBe(false);
  });

  it('accepts every filter operator, not_contains included', () => {
    const condition = { field: 'eventNow.title', operator: 'not_contains', value: 'break' };
    const filter = { type: 'local', filter: { rule: 'any', conditions: [condition] } };

    expect(automationSchema.parse({ ...automation, filter }).filter).toStrictEqual(filter);
  });

  it('refuses two triggers on one lifecycle', () => {
    const triggers = [{ cycle: TimerLifeCycle.onLoad }, { cycle: TimerLifeCycle.onLoad }];

    expect(automationSchema.safeParse({ ...automation, triggers }).success).toBe(false);
  });

  it('keeps skipOnResume on start triggers only', () => {
    const triggers = [
      { cycle: TimerLifeCycle.onStart, skipOnResume: true },
      { cycle: TimerLifeCycle.onFinish, skipOnResume: true },
    ];

    expect(automationSchema.parse({ ...automation, triggers }).triggers).toStrictEqual([
      { cycle: TimerLifeCycle.onStart, skipOnResume: true },
      { cycle: TimerLifeCycle.onFinish },
    ]);
  });

  it('accepts a shared filter and action by id', () => {
    const shared = {
      ...automation,
      filter: { type: 'shared', filterId: 'filter-1' },
      action: { type: 'shared', actionId: 'action-1' },
    };

    expect(automationSchema.parse(shared)).toStrictEqual(shared);
  });
});

describe('automationSettingsSchema', () => {
  it('gives each automation the id it is stored under', () => {
    const settings = automationSettingsSchema.parse({
      enabledAutomations: true,
      enabledOscIn: false,
      oscPortIn: 8888,
      automations: {
        'automation-1': {
          id: 'another-id',
          title: 'Lights',
          triggers: [],
          filter: { type: 'local', filter: { rule: 'all', conditions: [] } },
          action: { type: 'local', outputs: [] },
        },
      },
    });

    expect(settings.automations?.['automation-1']?.id).toBe('automation-1');
  });
});

describe('parseOutput', () => {
  describe('handles OSC outputs', () => {
    it('parses a valid payload', () => {
      const payload = {
        type: 'osc',
        targetIP: ' qlab ',
        targetPort: 1234,
        address: '/test',
        args: 'test',
      };
      const result = parseOutput(payload);
      expect(result).toStrictEqual({ ...payload, targetIP: 'qlab' });
    });

    it('throws on a invalid payload', () => {
      const payload = {
        type: 'osc',
        targetIP: 1234,
        targetPort: 1234,
        address: '/test',
        args: 'test',
      };
      expect(() => parseOutput(payload)).toThrow('Unexpected payload type:');
    });

    it('rejects invalid targets and ports', () => {
      expect(() =>
        parseOutput({ type: 'osc', targetIP: 'not a host', targetPort: 53000, address: '/test', args: '' }),
      ).toThrow('Invalid OSC target');
      expect(() =>
        parseOutput({ type: 'osc', targetIP: '127.0.0.1', targetPort: 70000, address: '/test', args: '' }),
      ).toThrow('Invalid OSC port');
    });

    it('allows runtime templates in a target hostname', () => {
      expect(
        parseOutput({
          type: 'osc',
          targetIP: '{{eventNow.custom.oscTarget}}',
          targetPort: 53000,
          address: '/test',
          args: '',
        }),
      ).toMatchObject({ targetIP: '{{eventNow.custom.oscTarget}}' });
    });

    it('rejects IPv6 targets', () => {
      expect(() =>
        parseOutput({ type: 'osc', targetIP: '::1', targetPort: 53000, address: '/test', args: '' }),
      ).toThrow('Invalid OSC target');
    });
  });
  describe('handles HTTP outputs', () => {
    it('parses a valid payload', () => {
      const payload = {
        type: 'http',
        url: 'http://asdasdas',
      };
      const result = parseOutput(payload);
      expect(result).toStrictEqual(payload);
    });

    it('throws on a invalid payload', () => {
      const payload = {
        type: 'http',
      };
      expect(() => parseOutput(payload)).toThrow('Unexpected payload type:');
    });

    it('rejects malformed and unsupported URLs', () => {
      expect(() => parseOutput({ type: 'http', url: 'localhost:3000/hook' })).toThrow('Invalid HTTP URL');
      expect(() => parseOutput({ type: 'http', url: 'ftp://example.com/hook' })).toThrow('Invalid HTTP URL');
    });

    it('allows runtime templates in HTTP URLs', () => {
      expect(parseOutput({ type: 'http', url: 'http://{{eventNow.customFields.webhookHost}}/hook' })).toEqual({
        type: 'http',
        url: 'http://{{eventNow.customFields.webhookHost}}/hook',
      });
    });

    it('allows a runtime template for a complete HTTP URL', () => {
      expect(parseOutput({ type: 'http', url: '{{eventNow.customFields.webhookUrl}}' })).toEqual({
        type: 'http',
        url: '{{eventNow.customFields.webhookUrl}}',
      });
    });
  });
  describe('handles Ontime outputs', () => {
    it('parses a valid payload', () => {
      const auxStart = {
        type: 'ontime',
        action: 'aux1-start',
      };
      expect(parseOutput(auxStart)).toStrictEqual(auxStart);
      const auxStop = {
        type: 'ontime',
        action: 'aux3-stop',
      };
      expect(parseOutput(auxStop)).toStrictEqual(auxStop);
      const auxPause = {
        type: 'ontime',
        action: 'aux2-pause',
      };
      expect(parseOutput(auxPause)).toStrictEqual(auxPause);
    });

    it('removes extra properties', () => {
      expect(
        parseOutput({
          type: 'ontime',
          action: 'aux1-start',
          time: 10,
        }),
      ).toStrictEqual({
        type: 'ontime',
        action: 'aux1-start',
      });
    });

    it('throws on a invalid payload', () => {
      const payload = {
        type: 'ontime',
        action: 'not-exist',
      };
      expect(() => parseOutput(payload)).toThrow('Invalid Ontime action');
    });

    it('parses message-set', () => {
      expect(
        parseOutput({
          type: 'ontime',
          action: 'message-set',
          text: 'test',
          visible: true,
        }),
      ).toMatchObject({
        text: 'test',
        visible: true,
      });
      expect(
        parseOutput({
          type: 'ontime',
          action: 'message-set',
          text: '',
          visible: false,
        }),
      ).toMatchObject({
        text: undefined,
        visible: false,
      });
      expect(
        parseOutput({
          type: 'ontime',
          action: 'message-set',
          text: '',
        }),
      ).toMatchObject({
        text: undefined,
        visible: undefined,
      });
      expect(() =>
        parseOutput({
          type: 'ontime',
          action: 'message-set',
          text: 123,
          visible: '',
        }),
      ).toThrow('Unexpected payload type:');
    });

    it('parses message-secondary', () => {
      expect(
        parseOutput({
          type: 'ontime',
          action: 'message-secondary',
          secondarySource: 'test',
        }),
      ).toMatchObject({
        secondarySource: null,
      });
      expect(
        parseOutput({
          type: 'ontime',
          action: 'message-secondary',
          secondarySource: '',
        }),
      ).toMatchObject({
        secondarySource: null,
      });
      expect(
        parseOutput({
          type: 'ontime',
          action: 'message-secondary',
          secondarySource: 'aux1',
        }),
      ).toMatchObject({
        secondarySource: 'aux1',
      });
      expect(
        parseOutput({
          type: 'ontime',
          action: 'message-secondary',
          secondarySource: 'secondary',
        }),
      ).toMatchObject({
        secondarySource: 'secondary',
      });
    });

    it('parses message-secondary with a text value', () => {
      expect(
        parseOutput({
          type: 'ontime',
          action: 'message-secondary',
          text: 'hello',
        }),
      ).toMatchObject({
        text: 'hello',
      });
      expect(
        parseOutput({
          type: 'ontime',
          action: 'message-secondary',
          secondarySource: undefined,
          text: 'hello',
        }),
      ).toMatchObject({
        text: 'hello',
      });
      expect(
        parseOutput({
          type: 'ontime',
          action: 'message-secondary',
          secondarySource: 'secondary',
          text: 'hello',
        }),
      ).toMatchObject({
        secondarySource: 'secondary',
        text: 'hello',
      });
      // an empty text is treated as no change
      expect(
        parseOutput({
          type: 'ontime',
          action: 'message-secondary',
          secondarySource: 'secondary',
          text: '',
        }),
      ).toMatchObject({
        secondarySource: 'secondary',
        text: undefined,
      });
      // text can be set while clearing the secondary source
      expect(
        parseOutput({
          type: 'ontime',
          action: 'message-secondary',
          secondarySource: null,
          text: 'hello',
        }),
      ).toMatchObject({
        secondarySource: null,
        text: 'hello',
      });
      expect(() =>
        parseOutput({
          type: 'ontime',
          action: 'message-secondary',
          secondarySource: 'secondary',
          text: 123,
        }),
      ).toThrow('Unexpected payload type:');
    });
  });
});
