import { OntimeEvent, OntimeView, isOntimeEvent, isOntimeGroup } from 'ontime-types';
import { useCallback, useMemo, useRef, useState } from 'react';

import FollowButton from '../../common/components/follow-button/FollowButton';
import EmptyFill from '../../common/components/state/EmptyFill';
import ViewParamsEditor from '../../common/components/view-params-editor/ViewParamsEditor';
import { ExpectedScheduleProvider } from '../../common/context/ExpectedScheduleContext';
import { useFollowLoaded } from '../../common/hooks/useFollowLoaded';
import { useSelectedEventId } from '../../common/hooks/useSocket';
import { useWindowTitle } from '../../common/hooks/useWindowTitle';
import { useViewOptionsStore } from '../../common/stores/viewOptions';
import { cx } from '../../common/utils/styleUtils';
import { getDefaultFormat } from '../../common/utils/time';
import { isTouchDevice } from '../../externals';
import { useTranslation } from '../../translation/TranslationProvider';
import { getGroupColours } from '../../views/common/group-colours/groupColours';
import ViewLoadError from '../../views/common/load-error/ViewLoadError';
import Loader from '../../views/common/loader/Loader';
import { getMainText, getPropertyValue } from '../../views/common/viewUtils';
import CustomFieldEditModal from './custom-field-edit-modal/CustomFieldEditModal';
import OperatorEvent from './operator-event/OperatorEvent';
import OperatorGroup from './operator-group/OperatorGroup';
import { getOperatorOptions, useOperatorOptions } from './operator.options';
import type { EditEvent } from './operator.types';
import { getGroupEdges, getSubscribedFields } from './operator.utils';
import StatusBar from './status-bar/StatusBar';
import { OperatorData, useOperatorData } from './useOperatorData';

import style from './Operator.module.scss';

/** Keeps the running event clear of the list edge when no group header is pinned above it */
const edgeOffset = 50;

export default function OperatorLoader() {
  const { data, status } = useOperatorData();

  useWindowTitle('Operator');

  if (status === 'pending') {
    return <Loader />;
  }

  if (status === 'error') {
    return <ViewLoadError />;
  }

  return (
    <ExpectedScheduleProvider>
      <Operator {...data} />
    </ExpectedScheduleProvider>
  );
}

function Operator({ rundown, rundownMetadata, customFields, customFieldsByKey, settings }: OperatorData) {
  const selectedEventId = useSelectedEventId();
  const isMirrored = useViewOptionsStore((state) => state.mirror);
  const { getLocalizedString } = useTranslation();
  const { subscribe, mainSource, secondarySource, shouldEdit, hidePast, showStart } = useOperatorOptions();

  const [showEditPrompt, setShowEditPrompt] = useState(false);
  const [editEvent, setEditEvent] = useState<EditEvent | null>(null);

  const stickyHeaderRef = useRef<HTMLDivElement | null>(null);

  // The header height varies with the viewport, so measure it at scroll time.
  const getTopOffset = useCallback(() => {
    const header = stickyHeaderRef.current;
    // Sit right under the pinned header, so it covers the previous event instead of half of it.
    return header ? header.offsetHeight + 2 : edgeOffset;
  }, []);

  const { scrollRef, selectedRef, isPaused, handleUserScroll, follow } = useFollowLoaded({
    selectedEventId,
    getTopOffset,
  });

  const timeoutId = useRef<NodeJS.Timeout | null>(null);

  const handleScroll = () => {
    if (timeoutId.current) {
      clearTimeout(timeoutId.current);
    }
    timeoutId.current = setTimeout(() => {
      setShowEditPrompt(false);
    }, 700);

    setShowEditPrompt(true);

    handleUserScroll();
  };

  const handleEdit = useCallback((event: EditEvent) => {
    setEditEvent({ ...event });
  }, []);

  // gather option data
  const defaultFormat = getDefaultFormat(settings?.timeFormat);
  const operatorOptions = useMemo(() => getOperatorOptions(customFields, defaultFormat), [customFields, defaultFormat]);

  const subscribedFields = useMemo(
    () => getSubscribedFields(subscribe, customFieldsByKey),
    [subscribe, customFieldsByKey],
  );

  const canEdit = shouldEdit && subscribe.length > 0;
  const hasEvents = rundown.order.length > 0;

  const renderEvent = (event: OntimeEvent) => {
    const { isPast, isLoaded } = rundownMetadata[event.id];

    if ((hidePast && isPast) || event.skip) {
      return null;
    }

    return (
      <OperatorEvent
        key={event.id}
        id={event.id}
        colour={event.colour}
        cue={event.cue}
        main={getMainText(event, mainSource) ?? ''}
        secondary={getPropertyValue(event, secondarySource, rundown.entries) ?? ''}
        timeStart={event.timeStart}
        dayOffset={event.dayOffset}
        duration={event.duration}
        delay={event.delay}
        isSelected={isLoaded}
        isPast={isPast}
        selectedRef={isLoaded ? selectedRef : undefined}
        showStart={showStart}
        custom={event.custom}
        subscribedFields={subscribedFields}
        onLongPress={canEdit ? handleEdit : undefined}
      />
    );
  };

  return (
    <div className={cx([style.operatorContainer, isMirrored && 'mirror'])} data-testid='operator-view'>
      <ViewParamsEditor target={OntimeView.Operator} viewOptions={operatorOptions} />
      {editEvent && <CustomFieldEditModal event={editEvent} onClose={() => setEditEvent(null)} />}

      <StatusBar />

      {canEdit && (
        <div className={style.editPromptAnchor}>
          <div className={cx([style.editPrompt, showEditPrompt && style.show])}>
            {isTouchDevice
              ? 'Press and hold an event to edit its custom fields'
              : 'Right click an event to edit its custom fields'}
          </div>
        </div>
      )}

      {!hasEvents ? (
        <EmptyFill text={getLocalizedString('common.no_data')} />
      ) : (
        <div className={style.operatorEvents} onWheel={handleScroll} onTouchMove={handleScroll} ref={scrollRef}>
          {rundown.order.map((entryId) => {
            const entry = rundown.entries[entryId];
            if (isOntimeEvent(entry)) {
              return renderEvent(entry);
            }

            if (isOntimeGroup(entry)) {
              const { isPast } = rundownMetadata[entry.id];
              const edges = getGroupEdges(entry, rundown.entries);

              const isCurrentParent = selectedEventId ? rundownMetadata[selectedEventId]?.groupId === entry.id : false;

              if (hidePast && isPast && !isCurrentParent) {
                return null;
              }

              return (
                <div className={style.groupSection} key={entry.id} style={getGroupColours(entry.colour)}>
                  <OperatorGroup
                    ref={isCurrentParent ? stickyHeaderRef : undefined}
                    title={entry.title}
                    first={edges && { ...edges.first, ...rundownMetadata[edges.first.id] }}
                    last={edges && { ...edges.last, ...rundownMetadata[edges.last.id] }}
                    timeStart={entry.timeStart}
                    timeEnd={entry.timeEnd}
                    duration={entry.duration}
                  />
                  {entry.entries.map((nestedEntryId) => {
                    const nestedEntry = rundown.entries[nestedEntryId];
                    return isOntimeEvent(nestedEntry) ? renderEvent(nestedEntry) : null;
                  })}
                </div>
              );
            }
            return null;
          })}
        </div>
      )}
      <FollowButton isVisible={isPaused} onClickHandler={follow} />
    </div>
  );
}
