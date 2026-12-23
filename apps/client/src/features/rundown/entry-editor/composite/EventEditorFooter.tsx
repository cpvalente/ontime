import { OntimeEvent } from 'ontime-types';

import CopyTag from '../../../../common/components/copy-tag/CopyTag';

import style from './EventEditorFooter.module.scss';

interface EventEditorFooterProps {
  events: OntimeEvent[];
}

export default function EventEditorFooter({ events }: EventEditorFooterProps) {
  // the commands load one event
  const event = events.length === 1 ? events[0] : null;
  const loadById = event ? `/ontime/load/id "${event.id}"` : '/ontime/load/id';
  const loadByCue = event ? `/ontime/load/cue "${event.cue}"` : '/ontime/load/cue';

  return (
    <div className={style.footer}>
      <CopyTag copyValue={loadById} disabled={!event}>
        {loadById}
      </CopyTag>
      <CopyTag copyValue={loadByCue} disabled={!event}>
        {loadByCue}
      </CopyTag>
    </div>
  );
}
