import type { EntryId } from 'ontime-types';
import { useId } from 'react';
import { IoCheckmark, IoCopy } from 'react-icons/io5';

import IconButton from '../../../../common/components/buttons/IconButton';
import * as Editor from '../../../../common/components/editor-utils/EditorUtils';
import Input from '../../../../common/components/input/input/Input';
import { useCopiedFlag } from '../../../../common/hooks/useCopiedFlag';
import { canCopyToClipboard, copyToClipboard } from '../../../../common/utils/copyToClipboard';
import EditorSection from './EditorSection';

import style from '../EntryEditor.module.scss';

interface EntryIdFieldProps {
  label: string;
  entryId: EntryId;
}

/** The id of the entry, to use in automations, integrations and links */
export default function EntryIdField({ label, entryId }: EntryIdFieldProps) {
  const inputId = useId();
  const { copied, flagCopied } = useCopiedFlag();

  const handleCopy = async () => {
    try {
      if (await copyToClipboard(entryId)) flagCopied();
    } catch {
      // the browser refused, the text can still be selected and copied by hand
    }
  };

  return (
    <EditorSection>
      <div>
        <Editor.Label htmlFor={inputId}>{label}</Editor.Label>
        <div className={style.idField}>
          <Input id={inputId} value={entryId} readOnly fluid onFocus={(event) => event.target.select()} />
          {/* browsers only allow writing to the clipboard over https and on localhost */}
          {canCopyToClipboard() && (
            <IconButton aria-label={`Copy ${label}`} title={`Copy ${label}`} onClick={handleCopy}>
              {copied ? <IoCheckmark /> : <IoCopy />}
            </IconButton>
          )}
        </div>
      </div>
    </EditorSection>
  );
}
