import { useTableNav } from '@table-nav/react';
import { functionalUpdate, useTable } from '@tanstack/react-table';
import {
  EntryId,
  MaybeNumber,
  OntimeEntry,
  SupportedEntry,
  TimeField,
  isOntimeDelay,
  isOntimeGroup,
  isOntimeMilestone,
} from 'ontime-types';
import { ComponentProps, KeyboardEvent, memo, useCallback, useMemo, useRef } from 'react';
import {
  ContextProp,
  ItemProps,
  TableComponents,
  TableProps,
  TableVirtuoso,
  TableVirtuosoHandle,
} from 'react-virtuoso';

import FollowButton from '../../../common/components/follow-button/FollowButton';
import EmptyFill from '../../../common/components/state/EmptyFill';
import EmptyRundown from '../../../common/components/state/EmptyRundown';
import { useEntryActionsContext } from '../../../common/context/EntryActionsContext';
import { useRundownWithMetadata, useScopedSelectedEventId } from '../../../common/hooks-query/useRundown';
import { useFlatEntries } from '../../../common/hooks-query/useRundownById';
import type { RundownMetadataObject } from '../../../common/utils/rundownMetadata';
import { useListFollow } from '../../../features/rundown/hooks/useListFollow';
import { usePersistedRundownOptions } from '../../../features/rundown/rundown.options';
import { useEventSelection } from '../../../features/rundown/useEventSelection';
import { AppMode } from '../../../ontimeConfig';
import { useTranslation } from '../../../translation/TranslationProvider';
import { usePersistedCuesheetOptions } from '../cuesheet.options';
import { useCuesheetPermissions } from '../useTablePermissions';
import { handleCellKeys } from './cellKeyboard';
import CuesheetHeader from './cuesheet-table-elements/CuesheetHeader';
import DelayRow from './cuesheet-table-elements/DelayRow';
import EventRow from './cuesheet-table-elements/EventRow';
import GroupRow from './cuesheet-table-elements/GroupRow';
import MilestoneRow from './cuesheet-table-elements/MilestoneRow';
import { TableMenu, useTableMenu } from './cuesheet-table-menu/useTableMenu';
import CuesheetTableHeaderToolbar from './cuesheet-table-settings/CuesheetTableHeaderToolbar';
import {
  CuesheetColumnDef,
  CuesheetColumn,
  CuesheetTable as CuesheetTableInstance,
  CuesheetTableMeta,
  cuesheetTableFeatures,
} from './cuesheetTable.features';
import { useColumnOrder, useColumnSizes, useColumnVisibility } from './useColumnManager';
import { useRowEvents } from './useRowEvents';

import style from './CuesheetTable.module.scss';

interface CuesheetTableProps {
  columns: CuesheetColumnDef[];
  cuesheetMode: AppMode;
  tableRoot: 'editor' | 'cuesheet';
  /** element which holds the options button, null until it is ready. Without it they are only in the menus of the header */
  optionsSlot?: HTMLElement | null;
}

const liveEventOffset = 50;

export default function CuesheetTable({ columns, cuesheetMode, tableRoot, optionsSlot }: CuesheetTableProps) {
  // entries keep their query cache references and metadata stays apart, so a change re-renders only the rows it touches
  const { data: rundown, status, rundownMetadata } = useRundownWithMetadata();
  const flatRundown = useFlatEntries(rundown);
  const selectedEventId = useScopedSelectedEventId();
  const { updateEntry, updateTimer, addEntry } = useEntryActionsContext();
  const { getLocalizedString } = useTranslation();
  const canCreateEntries = useCuesheetPermissions((state) => state.canCreateEntries) && cuesheetMode === AppMode.Edit;

  const useOptions = tableRoot === 'editor' ? usePersistedRundownOptions : usePersistedCuesheetOptions;
  const optionsStore = useOptions();
  const { hideTableSeconds, setOption } = optionsStore;

  const virtuosoRef = useRef<TableVirtuosoHandle | null>(null);
  const { listeners } = useTableNav();

  const options = useMemo(() => ({ hideTableSeconds, cuesheetMode }), [cuesheetMode, hideTableSeconds]);

  const { columnOrder, saveColumnOrder, resetColumnOrder } = useColumnOrder(columns, tableRoot);
  const { columnSizing, setColumnSizing } = useColumnSizes(tableRoot);
  const { columnVisibility, setColumnVisibility } = useColumnVisibility(tableRoot);

  const resetLayout = useCallback(() => {
    setColumnSizing({});
    resetColumnOrder();
  }, [resetColumnOrder, setColumnSizing]);

  const meta = useMemo(
    (): CuesheetTableMeta => ({
      handleUpdate: (entryId: EntryId, accessor: string, payload: string, isCustom = false) => {
        if (isCustom) {
          updateEntry({ id: entryId, custom: { [accessor]: payload } });
          return;
        }

        updateEntry({ id: entryId, [accessor]: payload });
      },
      handleUpdateTimer: (eventId: string, field: TimeField, payload: MaybeNumber) => {
        // the timer element already contains logic to avoid submitting a unchanged value
        updateTimer(eventId, field, payload);
      },
      setHideSeconds: (hide) => setOption('hideTableSeconds', hide),
      resetLayout,
      options,
    }),
    [options, resetLayout, setOption, updateEntry, updateTimer],
  );

  const table = useTable({
    features: cuesheetTableFeatures,
    data: flatRundown,
    columns,
    columnResizeMode: 'onChange',
    state: {
      columnOrder,
      columnVisibility,
      columnSizing,
    },
    onColumnOrderChange: (updater) => saveColumnOrder(functionalUpdate(updater, columnOrder)),
    onColumnVisibilityChange: setColumnVisibility,
    onColumnSizingChange: setColumnSizing,
    meta,
  });

  const setAllVisible = useCallback(() => {
    table.toggleAllColumnsVisible(true);
  }, [table]);

  // Run follows the current event until the user scrolls or navigates; explicit jumps reveal with the smallest scroll
  const rowIds = useMemo(() => flatRundown.map((entry) => entry.id), [flatRundown]);
  const isRunMode = cuesheetMode === AppMode.Run;
  const { scrollerRef, userScrolled, reveal, resume } = useListFollow({
    listRef: virtuosoRef,
    ids: rowIds,
    liveId: selectedEventId,
    isRunMode,
    offset: liveEventOffset,
    behavior: 'auto',
  });

  // a list which has just mounted is not measured yet, and ignores the scroll to the live event
  const liveIndex = isRunMode && selectedEventId ? rowIds.indexOf(selectedEventId) : -1;

  const isInEditor = tableRoot === 'editor';
  const menu = useTableMenu(!isRunMode, isInEditor);
  const rowEvents = useRowEvents({
    menu,
    // in Run, the cuesheet has nothing which acts on the selection
    canSelect: isInEditor || !isRunMode,
    // the user left the live event, Run would pull the table back to it
    onNavigate: isRunMode ? reveal : undefined,
  });

  /**
   * To improve performance on resizing, we memoise the column sizes
   * and pass them as CSS variables to the table container.
   */
  const columnSizeVars = useMemo(() => {
    const headers = table.getFlatHeaders();
    const colSizes: { [key: string]: number } = {};
    for (let i = 0; i < headers.length; i++) {
      const header = headers[i];
      if (!header) continue;
      colSizes[`--header-${header.id}-size`] = header.getSize();
      colSizes[`--col-${header.column.id}-size`] = header.column.getSize();
    }
    return colSizes;
    // eslint-disable-next-line react-compiler/react-compiler -- unfortunately this is what we need
    // eslint-disable-next-line react-hooks/exhaustive-deps -- this works well and follows documentation
  }, [columns, table.state.columnResizing, table.state.columnSizing]);

  const allLeafColumns = table.getAllLeafColumns();
  const visibleColumns = table.getVisibleLeafColumns();
  const { rows } = table.getRowModel();
  const virtuosoContext = useMemo(
    () => ({
      columnSizeVars,
      listeners,
      menu,
      options,
      rowEvents,
      rows,
      rundownMetadata,
      visibleColumns,
    }),
    [columnSizeVars, listeners, menu, options, rowEvents, rows, rundownMetadata, visibleColumns],
  );

  const computeItemKey = useCallback((_: number, item: OntimeEntry) => item.id, []);
  const fixedHeaderContent = useCallback(() => {
    return table
      .getHeaderGroups()
      .map((headerGroup) => (
        <CuesheetHeader
          key={headerGroup.id}
          columns={allLeafColumns}
          cuesheetMode={cuesheetMode}
          headerGroup={headerGroup}
        />
      ));
  }, [allLeafColumns, cuesheetMode, table]);

  // avoid showing the editable empty state before we know whether the rundown is actually empty
  if (status === 'pending') {
    return <EmptyFill text='Loading…' className={style.tableLoading} />;
  }

  if (status === 'error') {
    return <EmptyFill text={getLocalizedString('common.no_data')} className={style.tableLoading} />;
  }

  return (
    <>
      {optionsSlot && (
        <CuesheetTableHeaderToolbar
          columns={allLeafColumns}
          optionsStore={optionsStore}
          handleShowAllColumns={setAllVisible}
          handleResetLayout={resetLayout}
          optionsSlot={optionsSlot}
        />
      )}
      {flatRundown.length === 0 ? (
        <EmptyRundown
          handleAddNew={canCreateEntries ? (type: SupportedEntry) => addEntry({ type }) : undefined}
          className={style.tableLoading}
        />
      ) : (
        <div className={style.tableContainer}>
          <TableVirtuoso
            // rows still on screen would look for their place in a shorter rundown, and throw
            key={rundown.id}
            ref={virtuosoRef}
            scrollerRef={scrollerRef}
            data={flatRundown}
            initialTopMostItemIndex={liveIndex > 0 ? { index: liveIndex, align: 'start', offset: -liveEventOffset } : 0}
            context={virtuosoContext}
            style={isInEditor ? { paddingLeft: '1rem' } : undefined}
            computeItemKey={computeItemKey}
            increaseViewportBy={{ top: 100, bottom: 200 }}
            skipAnimationFrameInResizeObserver
            components={virtuosoComponents}
            fixedHeaderContent={fixedHeaderContent}
          />
          <FollowButton
            isVisible={isRunMode && Boolean(selectedEventId) && userScrolled}
            onClickHandler={resume}
            placement='panel'
          />
        </div>
      )}
    </>
  );
}

interface CuesheetVirtuosoContext {
  columnSizeVars: { [key: string]: number };
  listeners: ReturnType<typeof useTableNav>['listeners'];
  menu: TableMenu;
  options: CuesheetTableMeta['options'];
  rowEvents: ReturnType<typeof useRowEvents>;
  rows: ReturnType<CuesheetTableInstance['getRowModel']>['rows'];
  rundownMetadata: RundownMetadataObject;
  visibleColumns: CuesheetColumn[];
}

/**
 * A delay without a value has a row which is not shown, the arrows go past it
 * @returns whether the key was handled
 */
function skipHiddenDelays(event: KeyboardEvent<HTMLElement>): boolean {
  const cell = event.target;
  if (!(cell instanceof HTMLTableCellElement) || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return false;
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return false;

  const isUp = event.key === 'ArrowUp';
  const getNext = (row: Element | null | undefined) => (isUp ? row?.previousElementSibling : row?.nextElementSibling);

  const row = cell.parentElement;
  let nextRow = getNext(row);
  if (!row || !nextRow?.hasAttribute('data-hidden-delay')) return false;
  while (nextRow?.hasAttribute('data-hidden-delay')) nextRow = getNext(nextRow);

  const nextCell = nextRow?.children[Array.from(row.children).indexOf(cell)];
  if (nextCell instanceof HTMLElement) nextCell.focus();
  event.preventDefault();
  return true;
}

const CuesheetTableElement = memo(function CuesheetTableElement({
  style: injectedStyles,
  context,
  ...virtuosoProps
}: TableProps & ContextProp<CuesheetVirtuosoContext>) {
  const { listeners, rowEvents, visibleColumns } = context;

  return (
    <table
      className={style.cuesheet}
      id='cuesheet'
      style={{ ...injectedStyles, ...context.columnSizeVars }}
      {...listeners}
      onMouseDown={rowEvents.onMouseDown}
      onContextMenu={rowEvents.onContextMenu}
      onKeyDown={(event) => {
        if (!handleCellKeys(event, visibleColumns) && !skipHiddenDelays(event)) listeners.onKeyDown(event);
        rowEvents.afterKeyDown(event);
      }}
      {...virtuosoProps}
    />
  );
});

const CuesheetTableHead = memo(function CuesheetTableHead({
  context: _context,
  className: _className,
  ...virtuosoProps
}: ComponentProps<'thead'> & ContextProp<CuesheetVirtuosoContext>) {
  return <thead className={style.tableHeader} {...virtuosoProps} />;
});

const CuesheetTableRow = memo(function CuesheetTableRow({
  item: _item,
  // rows render their own cells, virtuoso's default content is a new element every render and would defeat the row memo
  children: _children,
  style: injectedStyles,
  context,
  ...virtuosoProps
}: ItemProps<OntimeEntry> & ContextProp<CuesheetVirtuosoContext>) {
  // eslint-disable-next-line react/destructuring-assignment
  const rowIndex = virtuosoProps['data-index'];
  const row = context.rows[rowIndex];
  const hasCursor = useEventSelection((state) => state.cursor === row?.original.id);
  const metadata = row ? context.rundownMetadata[row.original.id] : undefined;
  if (!row || !metadata) {
    return null;
  }

  const key = row.original.id;
  const entry = row.original;

  /**
   * Rows are memoised on these props, so they must carry everything a row renders.
   * The hook's table object changes every render, row.table is the stable instance.
   */
  const rowProps = {
    rowId: row.id,
    table: row.table,
    options: context.options,
    visibleColumns: context.visibleColumns,
    injectedStyles,
    hasCursor,
    menu: context.menu,
  };

  if (isOntimeGroup(entry)) {
    return <GroupRow key={key} entry={entry} {...rowProps} {...virtuosoProps} />;
  }

  if (isOntimeDelay(entry)) {
    return (
      <DelayRow
        key={key}
        entryId={entry.id}
        duration={entry.duration}
        groupColour={metadata.groupColour}
        options={context.options}
        visibleColumns={context.visibleColumns}
        injectedStyles={injectedStyles}
        hasCursor={hasCursor}
        menu={context.menu}
        {...virtuosoProps}
      />
    );
  }

  if (isOntimeMilestone(entry)) {
    return (
      <MilestoneRow
        key={key}
        entry={entry}
        isPast={metadata.isPast}
        parentBgColour={metadata.groupColour}
        {...rowProps}
        {...virtuosoProps}
      />
    );
  }

  return (
    <EventRow
      key={key}
      entry={entry}
      eventIndex={metadata.eventIndex}
      isFirstAfterGroup={metadata.isFirstAfterGroup}
      isLoaded={metadata.isLoaded}
      isPast={metadata.isPast}
      groupColour={metadata.groupColour}
      {...rowProps}
      {...virtuosoProps}
    />
  );
});

const virtuosoComponents: TableComponents<OntimeEntry, CuesheetVirtuosoContext> = {
  Table: CuesheetTableElement,
  TableHead: CuesheetTableHead,
  TableRow: CuesheetTableRow,
};
