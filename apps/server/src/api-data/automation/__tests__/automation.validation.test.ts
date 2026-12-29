import { TimerLifeCycle } from 'ontime-types';

import { automationSchema, automationSettingsSchema, outputSchema } from '../automation.validation.js';

describe('automationSchema', () => {
  const automation = {
    title: 'QLab: GO',
    triggers: [TimerLifeCycle.onStart],
    filter: { rule: 'all', conditions: [] },
    outputs: [],
  };

  it('cleans up the outputs it keeps', () => {
    const output = { type: 'osc', targetIP: ' 127.0.0.1 ', targetPort: 53000, address: '/test', args: '' };

    const withOutput = (outputs: object[]) => ({ ...automation, outputs });

    expect(automationSchema.parse(withOutput([output])).outputs).toStrictEqual([{ ...output, targetIP: '127.0.0.1' }]);
    expect(automationSchema.safeParse(withOutput([{ ...output, targetPort: 0 }])).success).toBe(false);
  });

  it('accepts every filter operator, not_contains included', () => {
    const condition = { field: 'eventNow.title', operator: 'not_contains', value: 'break' };
    const filter = { rule: 'any', conditions: [condition] };

    expect(automationSchema.parse({ ...automation, filter }).filter).toStrictEqual(filter);
  });

  it('refuses two triggers on one lifecycle', () => {
    const triggers = [TimerLifeCycle.onLoad, TimerLifeCycle.onLoad];

    expect(automationSchema.safeParse({ ...automation, triggers }).success).toBe(false);
  });
});

describe('automationSettingsSchema', () => {
  it('drops automations, which are changed through their own routes', () => {
    const settings = { enabledAutomations: true, enabledOscIn: false, oscPortIn: 8888 };

    expect(automationSettingsSchema.parse({ ...settings, automations: {} })).toStrictEqual(settings);
  });
});

describe('outputSchema', () => {
  describe('handles OSC outputs', () => {
    it('parses a valid payload', () => {
      const payload = {
        type: 'osc',
        targetIP: ' qlab ',
        targetPort: 1234,
        address: '/test',
        args: 'test',
      };
      const result = outputSchema.parse(payload);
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
      expect(() => outputSchema.parse(payload)).toThrow();
    });

    it('rejects invalid targets and ports', () => {
      expect(() =>
        outputSchema.parse({ type: 'osc', targetIP: 'not a host', targetPort: 53000, address: '/test', args: '' }),
      ).toThrow('Invalid OSC target');
      expect(() =>
        outputSchema.parse({ type: 'osc', targetIP: '127.0.0.1', targetPort: 70000, address: '/test', args: '' }),
      ).toThrow('Invalid OSC port');
    });

    it('allows runtime templates in a target hostname', () => {
      expect(
        outputSchema.parse({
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
        outputSchema.parse({ type: 'osc', targetIP: '::1', targetPort: 53000, address: '/test', args: '' }),
      ).toThrow('Invalid OSC target');
    });
  });
  describe('handles HTTP outputs', () => {
    it('parses a valid payload', () => {
      const payload = {
        type: 'http',
        url: 'http://asdasdas',
      };
      const result = outputSchema.parse(payload);
      expect(result).toStrictEqual(payload);
    });

    it('throws on a invalid payload', () => {
      const payload = {
        type: 'http',
      };
      expect(() => outputSchema.parse(payload)).toThrow();
    });

    it('rejects malformed and unsupported URLs', () => {
      expect(() => outputSchema.parse({ type: 'http', url: 'localhost:3000/hook' })).toThrow('Invalid HTTP URL');
      expect(() => outputSchema.parse({ type: 'http', url: 'ftp://example.com/hook' })).toThrow('Invalid HTTP URL');
    });

    it('allows runtime templates in HTTP URLs', () => {
      expect(outputSchema.parse({ type: 'http', url: 'http://{{eventNow.customFields.webhookHost}}/hook' })).toEqual({
        type: 'http',
        url: 'http://{{eventNow.customFields.webhookHost}}/hook',
      });
    });

    it('allows a runtime template for a complete HTTP URL', () => {
      expect(outputSchema.parse({ type: 'http', url: '{{eventNow.customFields.webhookUrl}}' })).toEqual({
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
      expect(outputSchema.parse(auxStart)).toStrictEqual(auxStart);
      const auxStop = {
        type: 'ontime',
        action: 'aux3-stop',
      };
      expect(outputSchema.parse(auxStop)).toStrictEqual(auxStop);
      const auxPause = {
        type: 'ontime',
        action: 'aux2-pause',
      };
      expect(outputSchema.parse(auxPause)).toStrictEqual(auxPause);
    });

    it('removes extra properties', () => {
      expect(
        outputSchema.parse({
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
      expect(() => outputSchema.parse(payload)).toThrow('Invalid Ontime action');
    });

    it('sets an aux timer to a time', () => {
      const setAux = { type: 'ontime', action: 'aux2-set', time: '5m' };
      expect(outputSchema.parse(setAux)).toStrictEqual(setAux);
      expect(() => outputSchema.parse({ type: 'ontime', action: 'aux2-set' })).toThrow();
      expect(() => outputSchema.parse({ ...setAux, time: 300 })).toThrow();
    });

    it('tells leaving the secondary source alone from clearing it', () => {
      const secondary = { type: 'ontime', action: 'message-secondary', text: 'hello' };
      expect(outputSchema.parse(secondary)).toEqual(secondary);
      expect(outputSchema.parse({ ...secondary, secondarySource: null })).toEqual({
        ...secondary,
        secondarySource: null,
      });
    });

    it('requires the text of a message-set, which may be empty', () => {
      expect(() => outputSchema.parse({ type: 'ontime', action: 'message-set', visible: true })).toThrow();
    });

    it('parses message-set', () => {
      expect(
        outputSchema.parse({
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
        outputSchema.parse({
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
        outputSchema.parse({
          type: 'ontime',
          action: 'message-set',
          text: '',
        }),
      ).toEqual({
        type: 'ontime',
        action: 'message-set',
      });
      expect(() =>
        outputSchema.parse({
          type: 'ontime',
          action: 'message-set',
          text: 123,
          visible: '',
        }),
      ).toThrow();
    });

    it('parses message-secondary', () => {
      expect(
        outputSchema.parse({
          type: 'ontime',
          action: 'message-secondary',
          secondarySource: 'test',
        }),
      ).toMatchObject({
        secondarySource: null,
      });
      expect(
        outputSchema.parse({
          type: 'ontime',
          action: 'message-secondary',
          secondarySource: '',
        }),
      ).toMatchObject({
        secondarySource: null,
      });
      expect(
        outputSchema.parse({
          type: 'ontime',
          action: 'message-secondary',
          secondarySource: 'aux1',
        }),
      ).toMatchObject({
        secondarySource: 'aux1',
      });
      expect(
        outputSchema.parse({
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
        outputSchema.parse({
          type: 'ontime',
          action: 'message-secondary',
          text: 'hello',
        }),
      ).toMatchObject({
        text: 'hello',
      });
      expect(
        outputSchema.parse({
          type: 'ontime',
          action: 'message-secondary',
          secondarySource: undefined,
          text: 'hello',
        }),
      ).toMatchObject({
        text: 'hello',
      });
      expect(
        outputSchema.parse({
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
        outputSchema.parse({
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
        outputSchema.parse({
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
        outputSchema.parse({
          type: 'ontime',
          action: 'message-secondary',
          secondarySource: 'secondary',
          text: 123,
        }),
      ).toThrow();
    });
  });

  it.each([null, 'osc', {}, { type: 'midi' }])('refuses %j, which is not an output', (output) => {
    expect(() => outputSchema.parse(output)).toThrow();
  });
});
