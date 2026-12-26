import { type TranslationObject, langEn } from 'ontime-types';
import { Suspense, lazy, useState } from 'react';

import { postUserTranslation } from '../../../../../common/api/assets';
import { maybeAxiosError } from '../../../../../common/api/utils';
import Button from '../../../../../common/components/buttons/Button';
import Dialog from '../../../../../common/components/dialog/Dialog';
import Info from '../../../../../common/components/info/Info';
import ExternalLink from '../../../../../common/components/link/external-link/ExternalLink';
import Modal from '../../../../../common/components/modal/Modal';
import { useCustomTranslation } from '../../../../../common/hooks-query/useCustomTranslation';
import { useOnLoadedProjectChange } from '../../../../../common/hooks-query/useProjectList';
import * as Panel from '../../../panel-utils/PanelUtils';
import OtherProjectWarning from './OtherProjectWarning';

import style from './CustomTranslationModal.module.scss';

const CodeEditor = lazy(() => import('./CodeEditor'));

const languagesUrl = 'https://github.com/cpvalente/ontime/tree/master/apps/client/src/translation/languages';

/**
 * The texts which are not the English ones, so the others keep following Ontime
 * @throws in words for the user, with what to fix
 */
function parseTexts(draft: string): TranslationObject {
  let texts: unknown;
  try {
    texts = JSON.parse(draft);
  } catch (error) {
    throw new Error(`The JSON is not complete, check for a missing quote or comma. ${maybeAxiosError(error)}`);
  }
  if (typeof texts !== 'object' || texts === null || Array.isArray(texts)) {
    throw new Error('Keep the texts between { and }');
  }
  const unknownKey = Object.keys(texts).find((key) => !Object.hasOwn(langEn, key));
  if (unknownKey !== undefined) throw new Error(`Ontime has no text called "${unknownKey}"`);
  return Object.fromEntries(Object.entries(texts).filter(([key, text]) => text !== langEn[key as keyof typeof langEn]));
}

interface TranslationModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function CustomTranslationModal({ isOpen, onClose }: TranslationModalProps) {
  const { data: customTexts, status } = useCustomTranslation();
  // null until the user edits, so the editor follows what is saved
  const [draft, setDraft] = useState<string | null>(null);
  const [isOtherProject, setIsOtherProject] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const close = () => {
    setConfirmDiscard(false);
    setDraft(null);
    setIsOtherProject(false);
    setError(null);
    onClose();
  };

  const handleClose = () => {
    if (isSaving) return;
    if (draft === null) {
      close();
    } else {
      setConfirmDiscard(true);
    }
  };

  // the texts belong to the project, edits of the previous one are not saved into the next
  // unsaved ones stay on screen, so they can be copied
  useOnLoadedProjectChange(() => {
    if (!isOpen) return;
    if (draft === null) {
      close();
    } else {
      setIsOtherProject(true);
    }
  });

  const handleSave = async () => {
    if (draft === null || isOtherProject) return;
    try {
      setError(null);
      setIsSaving(true);
      await postUserTranslation(parseTexts(draft));
      setDraft(null);
    } catch (saveError) {
      setError(maybeAxiosError(saveError));
    } finally {
      setIsSaving(false);
    }
  };

  const isDisabled = isOtherProject || isSaving || status !== 'success';

  return (
    <>
      <Modal
        title='Edit custom language'
        isOpen={isOpen}
        onClose={handleClose}
        showCloseButton
        showBackdrop
        bodyElements={
          <div className={style.editor}>
            <Suspense fallback={<Panel.Loader isLoading />}>
              <CodeEditor
                language='json'
                value={draft ?? JSON.stringify({ ...langEn, ...customTexts }, null, 2)}
                onChange={setDraft}
              />
            </Suspense>
          </div>
        }
        footerElements={
          <div className={style.footer}>
            {isOtherProject ? (
              <OtherProjectWarning />
            ) : (
              <Info>
                Change the texts on the right of each line, then choose Custom as the language of the views. Remove a
                line to go back to English.
                <ExternalLink href={languagesUrl}>Help translate Ontime</ExternalLink>
              </Info>
            )}
            {error && <Panel.Error>{error}</Panel.Error>}
            <Panel.InlineElements align='end'>
              <Button onClick={handleClose} disabled={isSaving}>
                Cancel
              </Button>
              <Button variant='primary' onClick={handleSave} disabled={isDisabled || draft === null} loading={isSaving}>
                Save changes
              </Button>
            </Panel.InlineElements>
          </div>
        }
      />
      <Dialog
        isOpen={confirmDiscard}
        onClose={() => setConfirmDiscard(false)}
        title='Discard changes'
        showBackdrop
        showCloseButton
        bodyElements='You have unsaved changes to the custom language. Close the editor and discard them?'
        footerElements={
          <>
            <Button size='large' onClick={() => setConfirmDiscard(false)}>
              Cancel
            </Button>
            <Button variant='destructive' size='large' onClick={close}>
              Discard changes
            </Button>
          </>
        }
      />
    </>
  );
}
