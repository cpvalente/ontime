import {
  CustomFieldType,
  CustomFields,
  MaybeNumber,
  OntimeEntry,
  TimeFormat,
  TimeStrategy,
  URLPreset,
  isOntimeDelay,
  isOntimeEvent,
} from 'ontime-types';
import { getDelayedEnd, getDelayedStart } from 'ontime-utils';
import { useCallback } from 'react';

import { getStrategyNote } from '../../../../common/components/input/time-input/timeInput.utils';
import { timerPlaceholder } from '../../../../common/utils/styleUtils';
import { formatDuration, formatTime, normaliseWallClock } from '../../../../common/utils/time';
import { AppMode } from '../../../../ontimeConfig';
import { getCuesheetColumnAccessPolicy } from '../../cuesheet.policies';
import type { CuesheetCellContext, CuesheetColumnDef, CuesheetTableMeta } from '../cuesheetTable.features';
import DelayedTime from './DelayedTime';
import EditableImage from './EditableImage';
import FlagCell from './FlagCell';
import GhostedText from './GhostedText';
import MultiLineCell from './MultiLineCell';
import MutedText from './MutedText';
import OptionCell from './OptionCell';
import SingleLineCell from './SingleLineCell';
import TimeInput from './TimeInput';

function getColumnLabel(column: CuesheetCellContext['column']): string {
  return typeof column.columnDef.header === 'string' ? column.columnDef.header : column.id;
}

const figureSpace = '\u2007';

/** A time of day, an hour with one digit takes the space of two so that the times of a column line up */
function formatCellTime(time: MaybeNumber, options: CuesheetTableMeta['options']): string {
  // an empty group has no times
  if (time === null) return timerPlaceholder;
  const formatted = formatTime(time, options.hideTableSeconds ? { format12: 'h:mm a', format24: 'HH:mm' } : undefined);
  return /^\d:/.test(formatted) ? `${figureSpace}${formatted}` : formatted;
}

interface EventTimeProps {
  plannedTime: number;
  delayedTime: number;
  /** the user set this time, the others follow from it */
  isSet: boolean;
  canWrite?: boolean;
  options: CuesheetTableMeta['options'];
  onSubmit: (newValue: MaybeNumber) => void;
  /** says what else a new time changes while it is typed */
  getNote?: (value: MaybeNumber) => string | null;
}

/** The planned time stays in place, the delayed time goes under it */
function EventTime({ plannedTime, delayedTime, isSet, canWrite, options, onSubmit, getNote }: EventTimeProps) {
  const delay = delayedTime - plannedTime;

  const planned = formatCellTime(plannedTime, options);

  return (
    <>
      {canWrite ? (
        <TimeInput initialValue={plannedTime} onSubmit={onSubmit} getNote={getNote} lockedValue={isSet}>
          {planned}
        </TimeInput>
      ) : (
        <MutedText numeric isSet={isSet}>
          {planned}
        </MutedText>
      )}
      {delay !== 0 && (
        <DelayedTime delay={delay}>{formatCellTime(normaliseWallClock(delayedTime), options)}</DelayedTime>
      )}
    </>
  );
}

function MakeStart({ getValue, row, table, column }: CuesheetCellContext) {
  if (!table.options.meta) {
    return null;
  }

  const { options } = table.options.meta;
  const event = row.original;
  if (!isOntimeEvent(event)) {
    return <MutedText numeric>{formatCellTime(getValue() as MaybeNumber, options)}</MutedText>;
  }

  return (
    <EventTime
      plannedTime={event.timeStart}
      delayedTime={getDelayedStart(event)}
      isSet={!event.linkStart}
      canWrite={column.columnDef.meta?.canWrite}
      options={options}
      onSubmit={(newValue) => table.options.meta?.handleUpdateTimer(event.id, 'timeStart', newValue)}
    />
  );
}

function MakeEnd({ getValue, row, table, column }: CuesheetCellContext) {
  if (!table.options.meta) {
    return null;
  }

  const { options } = table.options.meta;
  const event = row.original;
  if (!isOntimeEvent(event)) {
    return <MutedText numeric>{formatCellTime(getValue() as MaybeNumber, options)}</MutedText>;
  }

  return (
    <EventTime
      plannedTime={event.timeEnd}
      delayedTime={getDelayedEnd(event)}
      isSet={event.timeStrategy === TimeStrategy.LockEnd}
      canWrite={column.columnDef.meta?.canWrite}
      options={options}
      onSubmit={(newValue) => table.options.meta?.handleUpdateTimer(event.id, 'timeEnd', newValue)}
      getNote={(value) => getStrategyNote(event, 'timeEnd', value)}
    />
  );
}

function MakeDuration({ getValue, row, table, column }: CuesheetCellContext) {
  if (!table.options.meta) {
    return null;
  }

  const event = row.original;
  if (!isOntimeEvent(event)) {
    const duration = getValue() as number;
    // as in the rundown list, with seconds a long one does not fit in the column
    return <MutedText numeric>{formatDuration(duration)}</MutedText>;
  }

  const update = (newValue: MaybeNumber) =>
    table.options.meta?.handleUpdateTimer(row.original.id, 'duration', newValue);

  const duration = getValue() as number;
  const isDurationLocked = event.timeStrategy === TimeStrategy.LockDuration;
  const formattedDuration = formatDuration(duration, false);

  const canWrite = column.columnDef.meta?.canWrite;
  if (!canWrite) {
    return (
      <MutedText numeric isSet={isDurationLocked}>
        {formattedDuration}
      </MutedText>
    );
  }

  return (
    <TimeInput
      isDuration
      initialValue={duration}
      onSubmit={update}
      getNote={(value) => getStrategyNote(event, 'duration', value)}
      lockedValue={isDurationLocked}
    >
      {formattedDuration}
    </TimeInput>
  );
}

function MakeMultiLineField({ row, column, table }: CuesheetCellContext) {
  const update = useCallback(
    (newValue: string) => {
      table.options.meta?.handleUpdate(row.original.id, column.id, newValue, false);
    },
    [column.id, row.original.id, table],
  );

  // not all entries have all properties (eg groups)
  const initialValue = row.original[column.id as keyof OntimeEntry];
  if (typeof initialValue !== 'string') {
    return null;
  }

  const canWrite = column.columnDef.meta?.canWrite;
  if (!canWrite) {
    return <GhostedText multiline>{initialValue}</GhostedText>;
  }

  return (
    <MultiLineCell
      initialValue={initialValue as string}
      fieldId={column.id}
      fieldLabel={getColumnLabel(column)}
      handleUpdate={update}
    />
  );
}

function LazyImage({ row, column, table }: CuesheetCellContext) {
  const update = useCallback(
    (newValue: string) => {
      table.options.meta?.handleUpdate(row.original.id, column.id, newValue, true);
    },
    [column.id, row.original.id, table],
  );

  const event = row.original;
  if (isOntimeDelay(event)) {
    return null;
  }

  const canWrite = column.columnDef.meta?.canWrite;
  // entries only carry the fields which were filled
  const initialValue = event.custom[column.id] ?? '';
  const { header } = column.columnDef;
  const title = typeof header === 'string' ? header : 'Image';
  return <EditableImage initialValue={initialValue} title={title} updateValue={update} readOnly={!canWrite} />;
}

function MakeSingleLineField({ row, column, table }: CuesheetCellContext) {
  const update = useCallback(
    (newValue: string) => {
      table.options.meta?.handleUpdate(row.original.id, column.id, newValue, false);
    },
    [column.id, row.original.id, table],
  );

  // not all entries have all properties (eg groups)
  const initialValue = row.original[column.id as keyof OntimeEntry];
  if (typeof initialValue !== 'string') {
    return null;
  }

  const canWrite = column.columnDef.meta?.canWrite;
  if (!canWrite) {
    return <GhostedText>{initialValue}</GhostedText>;
  }

  return (
    <SingleLineCell
      initialValue={initialValue as string}
      fieldId={column.id}
      fieldLabel={getColumnLabel(column)}
      handleUpdate={update}
    />
  );
}

function MakeFlagField({ row }: CuesheetCellContext) {
  const event = row.original;
  if (!isOntimeEvent(event) || !event.flag) {
    return null;
  }
  return <FlagCell />;
}

function MakeCustomField({ row, column, table }: CuesheetCellContext) {
  const update = useCallback(
    (newValue: string) => {
      table.options.meta?.handleUpdate(row.original.id, column.id, newValue, true);
    },
    [column.id, row.original.id, table],
  );

  const event = row.original;
  if (isOntimeDelay(event)) {
    return null;
  }

  // entries will not contain the field if there is no value set by the user
  // event if there is no initial value, we still render the cell
  const initialValue = event.custom[column.id] ?? '';

  const canWrite = column.columnDef.meta?.canWrite;
  if (!canWrite) {
    return <GhostedText multiline>{initialValue}</GhostedText>;
  }

  return (
    <MultiLineCell
      initialValue={initialValue}
      fieldId={column.id}
      fieldLabel={getColumnLabel(column)}
      handleUpdate={update}
    />
  );
}

function MakeOptionField({ row, column, table }: CuesheetCellContext) {
  const update = useCallback(
    (newValue: string) => {
      table.options.meta?.handleUpdate(row.original.id, column.id, newValue, true);
    },
    [column.id, row.original.id, table],
  );

  const event = row.original;
  const field = column.columnDef.meta?.customField;
  if (isOntimeDelay(event) || field?.type !== 'option') {
    return null;
  }

  return (
    <OptionCell
      field={field}
      value={event.custom[column.id] ?? ''}
      readOnly={!column.columnDef.meta?.canWrite}
      handleUpdate={update}
    />
  );
}

function getCustomFieldCell(type: CustomFieldType) {
  switch (type) {
    case 'text':
      return MakeCustomField;
    case 'image':
      return LazyImage;
    case 'option':
      return MakeOptionField;
  }
}

/**
 * we cant use the createColumnHelper() because we have custom logic for rendering the cells
 * This means that the display columns: index and action are added inline by the row components
 */
export function makeCuesheetColumns(
  customFields: CustomFields,
  cuesheetMode: AppMode,
  preset: URLPreset | undefined,
  timeFormat: TimeFormat,
): CuesheetColumnDef[] {
  const columnsDef: CuesheetColumnDef[] = [];
  // AM and PM need the room, also in a column which was saved with less
  const timeOfDaySize = timeFormat === '12' ? 100 : 75;
  const { canRead, canWrite } = getCuesheetColumnAccessPolicy(preset, cuesheetMode);

  if (canRead('flag')) {
    columnsDef.push({
      accessorKey: 'flag',
      id: 'flag',
      header: 'Flag',
      cell: MakeFlagField,
      size: 45,
      minSize: 45,
      meta: { canWrite: canWrite('flag') },
    });
  }

  if (canRead('cue')) {
    columnsDef.push({
      accessorKey: 'cue',
      id: 'cue',
      header: 'Cue',
      cell: MakeSingleLineField,
      size: 75,
      minSize: 40,
      meta: { canWrite: canWrite('cue') },
    });
  }

  if (canRead('timeStart')) {
    columnsDef.push({
      accessorKey: 'timeStart',
      id: 'timeStart',
      header: 'Start',
      cell: MakeStart,
      size: timeOfDaySize,
      minSize: timeOfDaySize,
      meta: { canWrite: canWrite('timeStart') },
    });
  }

  if (canRead('timeEnd')) {
    columnsDef.push({
      accessorKey: 'timeEnd',
      id: 'timeEnd',
      header: 'End',
      cell: MakeEnd,
      size: timeOfDaySize,
      minSize: timeOfDaySize,
      meta: { canWrite: canWrite('timeEnd') },
    });
  }

  if (canRead('duration')) {
    columnsDef.push({
      accessorKey: 'duration',
      id: 'duration',
      header: 'Duration',
      cell: MakeDuration,
      size: 75,
      minSize: 75,
      meta: { canWrite: canWrite('duration') },
    });
  }

  if (canRead('title')) {
    columnsDef.push({
      accessorKey: 'title',
      id: 'title',
      header: 'Title',
      cell: MakeSingleLineField,
      size: 250,
      minSize: 75,
      meta: { canWrite: canWrite('title') },
    });
  }

  if (canRead('note')) {
    columnsDef.push({
      accessorKey: 'note',
      id: 'note',
      header: 'Note',
      cell: MakeMultiLineField,
      size: 250,
      minSize: 75,
      meta: { canWrite: canWrite('note') },
    });
  }

  // custom fields at the end, in the project order
  for (const field of customFields) {
    const permissionKey = `custom-${field.key}`;
    if (!canRead(permissionKey)) continue;
    columnsDef.push({
      accessorKey: field.key,
      id: field.key,
      header: field.label,
      cell: getCustomFieldCell(field.type),
      size: 250,
      minSize: 75,
      meta: {
        colour: field.colour,
        canWrite: canWrite(permissionKey),
        customField: field,
      },
    });
  }

  return columnsDef;
}
