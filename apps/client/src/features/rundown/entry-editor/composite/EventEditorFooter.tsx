import { OntimeEvent } from 'ontime-types';

import CopyTag from '../../../../common/components/copy-tag/CopyTag';
import EditorSection from './EditorSection';

export default function EventEditorFooter({ event }: { event: OntimeEvent }) {
  return (
    <EditorSection title='Event ID'>
      <CopyTag copyValue={event.id}>{event.id}</CopyTag>
    </EditorSection>
  );
}
