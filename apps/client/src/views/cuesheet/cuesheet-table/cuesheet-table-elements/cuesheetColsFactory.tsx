import {
  CustomFieldType,
  CustomFields,
  MaybeNumber,
  OntimeEntry,
  TimeStrategy,
  URLPreset,
  isOntimeDelay,
  isOntimeEvent,
} from 'ontime-types';
import { getDelayedEnd, millisToString } from 'ontime-utils';
import { useCallback } from 'react';

import DelayIndicator from '../../../../common/components/delay-indicator/DelayIndicator';
import { getStrategyNote } from '../../../../common/components/input/time-input/timeInput.utils';
import { formatDuration, formatTime } from '../../../../common/utils/time';
import { AppMode } from '../../../../ontimeConfig';
import { getCuesheetColumnAccessPolicy } from '../../cuesheet.policies';
import type { CuesheetCellContext, CuesheetColumnDef } from '../cuesheetTable.features';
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

function MakeStart({ getValue, row, table, column }: CuesheetCellContext) {
  if (!table.options.meta) {
    return null;
  }

  const { showDelayedTimes, hideTableSeconds } = table.options.meta.options;
  const formatOpts = hideTableSeconds ? { format12: 'h:mm a', format24: 'HH:mm' } : undefined;

  const event = row.original;
  if (!isOntimeEvent(event)) {
    return <MutedText numeric>{formatTime(getValue() as number, formatOpts)}</MutedText>;
  }

  const update = (newValue: MaybeNumber) =>
    table.options.meta?.handleUpdateTimer(row.original.id, 'timeStart', newValue);

  const startTime = getValue() as number;
  const isStartLocked = !event.linkStart;
  const displayTime = showDelayedTimes ? startTime + event.delay : startTime;
  const formattedTime = formatTime(displayTime, formatOpts);

  const canWrite = column.columnDef.meta?.canWrite;
  if (!canWrite) {
    return (
      <MutedText numeric>
        {formattedTime}
        <DelayIndicator delayValue={event.delay} tooltipPrefix={millisToString(startTime)} />
      </MutedText>
    );
  }
  return (
    <TimeInput initialValue={startTime} onSubmit={update} lockedValue={isStartLocked} delayed={event.delay !== 0}>
      {formattedTime}
      <DelayIndicator delayValue={event.delay} tooltipPrefix={millisToString(startTime)} />
    </TimeInput>
  );
}

function MakeEnd({ getValue, row, table, column }: CuesheetCellContext) {
  if (!table.options.meta) {
    return null;
  }

  const { showDelayedTimes, hideTableSeconds } = table.options.meta.options;
  const formatOpts = hideTableSeconds ? { format12: 'h:mm a', format24: 'HH:mm' } : undefined;

  const event = row.original;
  if (!isOntimeEvent(event)) {
    return <MutedText numeric>{formatTime(getValue() as number, formatOpts)}</MutedText>;
  }

  const update = (newValue: MaybeNumber) => table.options.meta?.handleUpdateTimer(row.original.id, 'timeEnd', newValue);

  const endTime = getValue() as number;
  const isEndLocked = event.timeStrategy === TimeStrategy.LockEnd;
  const displayTime = showDelayedTimes ? getDelayedEnd({ ...event, timeEnd: endTime }) : endTime;
  const formattedTime = formatTime(displayTime, formatOpts);
  // a delay never moves a count to end deadline, so the end has nothing to flag
  const endDelay = event.countToEnd ? 0 : event.delay;

  const canWrite = column.columnDef.meta?.canWrite;
  if (!canWrite) {
    return (
      <MutedText numeric>
        {formattedTime}
        <DelayIndicator delayValue={endDelay} tooltipPrefix={millisToString(endTime)} />
      </MutedText>
    );
  }

  return (
    <TimeInput
      initialValue={endTime}
      onSubmit={update}
      getNote={(value) => getStrategyNote(event, 'timeEnd', value)}
      lockedValue={isEndLocked}
      delayed={endDelay !== 0}
    >
      {formattedTime}
      <DelayIndicator delayValue={endDelay} tooltipPrefix={millisToString(endTime)} />
    </TimeInput>
  );
}

function MakeDuration({ getValue, row, table, column }: CuesheetCellContext) {
  if (!table.options.meta) {
    return null;
  }

  const event = row.original;
  if (!isOntimeEvent(event)) {
    const duration = getValue() as number;
    return <MutedText numeric>{formatDuration(duration, false)}</MutedText>;
  }

  const update = (newValue: MaybeNumber) =>
    table.options.meta?.handleUpdateTimer(row.original.id, 'duration', newValue);

  const duration = getValue() as number;
  const isDurationLocked = event.timeStrategy === TimeStrategy.LockDuration;
  const formattedDuration = formatDuration(duration, false);

  const canWrite = column.columnDef.meta?.canWrite;
  if (!canWrite) {
    return <MutedText numeric>{formattedDuration}</MutedText>;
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
): CuesheetColumnDef[] {
  const columnsDef: CuesheetColumnDef[] = [];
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
      size: 75,
      minSize: 75,
      meta: { canWrite: canWrite('timeStart') },
    });
  }

  if (canRead('timeEnd')) {
    columnsDef.push({
      accessorKey: 'timeEnd',
      id: 'timeEnd',
      header: 'End',
      cell: MakeEnd,
      size: 75,
      minSize: 75,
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
