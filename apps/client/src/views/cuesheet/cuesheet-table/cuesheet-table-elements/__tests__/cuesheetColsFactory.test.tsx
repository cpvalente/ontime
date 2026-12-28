import { OntimeEvent, SupportedEntry, TimeStrategy } from 'ontime-types';
import { MILLIS_PER_HOUR, MILLIS_PER_MINUTE } from 'ontime-utils';
import { ComponentType } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { AppMode } from '../../../../../ontimeConfig';
import type { CuesheetCellContext } from '../../cuesheetTable.features';
import { makeCuesheetColumns } from '../cuesheetColsFactory';

const event = {
  id: 'event',
  type: SupportedEntry.Event,
  timeStart: 10 * MILLIS_PER_HOUR,
  timeEnd: 11 * MILLIS_PER_HOUR,
  duration: MILLIS_PER_HOUR,
  timeStrategy: TimeStrategy.LockDuration,
  linkStart: false,
  countToEnd: false,
  delay: 10 * MILLIS_PER_MINUTE,
} as OntimeEvent;

const columns = makeCuesheetColumns([], AppMode.Run, undefined);

function renderTime(field: 'timeStart' | 'timeEnd', patch: Partial<OntimeEvent> = {}, showDelayedTimes = true) {
  const entry = { ...event, ...patch };
  const column = { id: field, columnDef: columns.find((column) => column.id === field) };
  const Cell = column.columnDef?.cell as ComponentType<CuesheetCellContext>;
  const context = {
    getValue: () => entry[field],
    row: { original: entry },
    column,
    table: { options: { meta: { options: { showDelayedTimes, hideTableSeconds: false } } } },
  } as unknown as CuesheetCellContext;
  return renderToStaticMarkup(<Cell {...context} />).match(/\d\d:\d\d:\d\d/g);
}

describe('times of a delayed event', () => {
  it('shows the delayed times under the planned ones', () => {
    expect(renderTime('timeStart')).toEqual(['10:00:00', '10:10:00']);
    expect(renderTime('timeEnd')).toEqual(['11:00:00', '11:10:00']);
  });

  it('shows only the planned times when the delayed times are hidden', () => {
    expect(renderTime('timeStart', {}, false)).toEqual(['10:00:00']);
  });

  it('shows only the planned time of a count to end deadline, which a delay does not move', () => {
    expect(renderTime('timeEnd', { countToEnd: true })).toEqual(['11:00:00']);
  });

  it('shows a time of day when a negative delay moves the start to the day before', () => {
    expect(renderTime('timeStart', { timeStart: 0, delay: -MILLIS_PER_MINUTE })).toEqual(['00:00:00', '23:59:00']);
  });
});
