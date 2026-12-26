import { CustomFields, ProjectData } from 'ontime-types';

import { getOperatorOptions } from '../../../../features/operator/operator.options';
import { getBackstageOptions } from '../../../../views/backstage/backstage.options';
import { getCountdownOptions } from '../../../../views/countdown/countdown.options';
import { getStudioOptions } from '../../../../views/studio/studio.options';
import { getTimelineOptions } from '../../../../views/timeline/timeline.options';
import { getTimerOptions } from '../../../../views/timer/timer.options';
import type { ParamField, ViewOption } from '../viewParams.types';

const fields: CustomFields = [];
const views: Record<string, ViewOption[]> = {
  timer: getTimerOptions('HH:mm', fields),
  timeline: getTimelineOptions('HH:mm', fields),
  studio: getStudioOptions('HH:mm', fields),
  countdown: getCountdownOptions('HH:mm', fields, []),
  backstage: getBackstageOptions('HH:mm', fields, { custom: [] } as unknown as ProjectData),
  operator: getOperatorOptions(fields, 'HH:mm'),
};

describe('view options', () => {
  test('a setting in several views has the same name and description in all of them', () => {
    // the cards of Timer and Studio are different elements
    const exceptions = ['hideCards'];
    const seen = new Map<string, Pick<ParamField, 'title' | 'description' | 'type'>>();

    for (const options of Object.values(views).flatMap((sections) => sections.flatMap((section) => section.options))) {
      const { id, title, description, type } = options;
      if (exceptions.includes(id)) continue;
      expect({ title, description, type }).toStrictEqual(seen.get(id) ?? { title, description, type });
      seen.set(id, { title, description, type });
    }
  });

  test('the sections have the same order in every view', () => {
    const order = ['Clock', 'Timer', 'Data sources', 'Schedule', 'Element visibility', 'Style', 'Hidden options'];
    for (const sections of Object.values(views)) {
      const positions = sections.map(({ title }) => order.indexOf(title));
      expect(positions).not.toContain(-1);
      expect(positions).toStrictEqual(positions.toSorted((a, b) => a - b));
    }
  });

  test('every on/off setting is off by default', () => {
    const switches = Object.values(views)
      .flatMap((sections) => sections.flatMap((section) => section.options))
      .filter((option) => option.type === 'boolean');
    expect(switches.filter((option) => option.defaultValue !== false)).toStrictEqual([]);
  });
});
