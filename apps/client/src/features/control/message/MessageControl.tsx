import { SecondarySource } from 'ontime-types';
import { KeyboardEvent, useState } from 'react';

import Input from '../../../common/components/input/input/Input';
import Select from '../../../common/components/select/Select';
import { setMessage, useSecondaryInput, useTimerMessageInput } from '../../../common/hooks/useSocket';
import ControlSection from '../control-section/ControlSection';
import ExtractButton from '../control-section/ExtractButton';
import InputRow from './InputRow';
import TimerViewControl from './TimerViewControl';

interface MessageControlProps {
  isExtracted: boolean;
}

export default function MessageControl({ isExtracted }: MessageControlProps) {
  return (
    <>
      <TimerViewControl />
      <ControlSection
        title='Message'
        actions={!isExtracted && <ExtractButton subject='messages' location='messagecontrol' />}
      >
        <TimerMessageInput />
        <SecondaryInput />
      </ControlSection>
    </>
  );
}

export function TimerMessageInput() {
  const { text, visible } = useTimerMessageInput();
  const draft = useDraft(text);
  const isPending = visible && draft.isChanged;

  const apply = () => {
    setMessage.showTimerMessage(draft.value);
    draft.discard();
  };

  const handleButton = () => {
    if (visible && !isPending) {
      setMessage.timerVisible(false);
    } else {
      apply();
    }
  };

  return (
    <InputRow label='Timer message' isLive={visible} isPending={isPending} onButtonClick={handleButton}>
      <Input
        fluid
        aria-label='Timer message'
        placeholder='Message shown fullscreen in stage timer'
        value={draft.value}
        onChange={(event) => draft.edit(event.target.value)}
        onKeyDown={(event) => handleDraftKeys(event, isPending, apply, draft.discard)}
      />
    </InputRow>
  );
}

type Source = NonNullable<SecondarySource>;

const secondarySourceOptions: { value: Source; label: string }[] = [
  { value: 'aux1', label: 'Aux 1' },
  { value: 'aux2', label: 'Aux 2' },
  { value: 'aux3', label: 'Aux 3' },
  { value: 'secondary', label: 'Message' },
];

export function SecondaryInput() {
  const { text, source } = useSecondaryInput();
  // while hidden, the row offers what was last on screen, whoever put it there
  const [lastSource, setLastSource] = useState<Source>(source ?? 'secondary');
  if (source !== null && source !== lastSource) setLastSource(source);

  const sourceDraft = useDraft(source ?? lastSource);
  const textDraft = useDraft(text);

  const isMessage = sourceDraft.value === 'secondary';
  const isLive = source !== null;
  const isPending = isLive && (sourceDraft.isChanged || (isMessage && textDraft.isChanged));

  const discard = () => {
    sourceDraft.discard();
    textDraft.discard();
  };

  const apply = () => {
    setMessage.showSecondary(sourceDraft.value, textDraft.value);
    discard();
  };

  const handleButton = () => {
    if (isLive && !isPending) {
      setMessage.timerSecondarySource(null);
    } else {
      apply();
    }
  };

  return (
    <InputRow
      label='Secondary'
      isLive={isLive}
      isPending={isPending}
      onButtonClick={handleButton}
      data-testid='toggle secondary'
    >
      <Select
        aria-label='Secondary source'
        value={sourceDraft.value}
        options={secondarySourceOptions}
        onValueChange={(value: Source | null) => {
          if (value !== null) sourceDraft.edit(value);
        }}
      />
      <Input
        fluid
        aria-label='Secondary message'
        disabled={!isMessage}
        placeholder={isMessage ? 'Secondary text' : 'Used when the source is Message'}
        value={textDraft.value}
        onChange={(event) => textDraft.edit(event.target.value)}
        onKeyDown={(event) => handleDraftKeys(event, isPending, apply, discard)}
      />
    </InputRow>
  );
}

/**
 * A field which follows the live value until the user changes it
 */
function useDraft<T extends string>(live: T) {
  const [edited, setEdited] = useState<T | null>(null);
  // an edit which matches what is live would otherwise override the next live value
  if (edited === live) setEdited(null);

  return {
    value: edited ?? live,
    isChanged: edited !== null,
    edit: setEdited,
    discard: () => setEdited(null),
  };
}

function handleDraftKeys(
  event: KeyboardEvent<HTMLInputElement>,
  isPending: boolean,
  apply: () => void,
  discard: () => void,
) {
  // these keys also end an input method composition
  if (event.nativeEvent.isComposing) return;
  if (event.key === 'Enter' && isPending) {
    apply();
  } else if (event.key === 'Escape') {
    discard();
  }
}
