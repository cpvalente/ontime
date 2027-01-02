import { runtimeStorePlaceholder } from 'ontime-types';

import { toAutomationState } from '../automation.state.js';
import { parseTemplateNested } from '../automation.templates.js';

describe('toAutomationState()', () => {
  const state = toAutomationState({
    ...runtimeStorePlaceholder,
    offset: { ...runtimeStorePlaceholder.offset, absolute: 40, relative: 10, expectedRundownEnd: 500 },
  });

  test('offers the offset since the last reset as offset.current', () => {
    expect(parseTemplateNested('{{offset.current}} {{offset.expectedRundownEnd}}', state)).toBe('10 500');
  });

  test('does not offer offset.absolute or offset.relative', () => {
    expect(parseTemplateNested('{{offset.absolute}} {{offset.relative}}', state)).toBe(
      '{{offset.absolute}} {{offset.relative}}',
    );
  });
});
