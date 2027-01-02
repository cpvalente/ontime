import { Suspense, lazy, useEffect, useRef, useState } from 'react';

import { getCSSContents, getCSSExample, postCSSContents } from '../../../../../common/api/assets';
import { maybeAxiosError } from '../../../../../common/api/utils';
import Button from '../../../../../common/components/buttons/Button';
import ConfirmDialog from '../../../../../common/components/confirm-dialog/ConfirmDialog';
import Help from '../../../../../common/components/help/Help';
import Info from '../../../../../common/components/info/Info';
import Modal from '../../../../../common/components/modal/Modal';
import { useOnLoadedProjectChange } from '../../../../../common/hooks-query/useProjectList';
import useViewSettings from '../../../../../common/hooks-query/useViewSettings';
import * as Panel from '../../../panel-utils/PanelUtils';
import OtherProjectWarning from './OtherProjectWarning';

import style from './StyleEditorModal.module.scss';

const CodeEditor = lazy(() => import('./CodeEditor'));

interface CodeEditorModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function CodeEditorModal({ isOpen, onClose }: CodeEditorModalProps) {
  const { data: viewSettings, status: viewSettingsStatus } = useViewSettings();
  const [savedCss, setSavedCss] = useState('');
  const [draftCss, setDraftCss] = useState('');
  const [cssLoadStatus, setCssLoadStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [saveLoading, setSaveLoading] = useState(false);
  const [exampleLoading, setExampleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [isOtherProject, setIsOtherProject] = useState(false);
  const exampleRequestId = useRef(0);

  const isDirty = savedCss.trim() !== draftCss.trim();

  // the override belongs to the project, edits of the previous one are not saved into the next
  // unsaved ones stay on screen, so they can be copied
  useOnLoadedProjectChange(() => {
    if (!isOpen) return;
    exampleRequestId.current++;
    setExampleLoading(false);
    if (isDirty) {
      setIsOtherProject(true);
      return;
    }
    setConfirmDiscard(false);
    onClose();
  });

  const isOverrideEnabled = viewSettings.overrideStyles;

  const handleLoadExample = async () => {
    const requestId = ++exampleRequestId.current;
    try {
      setError(null);
      setExampleLoading(true);
      const defaultCss = await getCSSExample();
      if (requestId !== exampleRequestId.current) {
        return;
      }
      setDraftCss(defaultCss);
    } catch (exampleError) {
      if (requestId === exampleRequestId.current) {
        setError(maybeAxiosError(exampleError));
      }
    } finally {
      if (requestId === exampleRequestId.current) {
        setExampleLoading(false);
      }
    }
  };

  const handleDraftChange = (css: string) => {
    exampleRequestId.current++;
    setExampleLoading(false);
    setDraftCss(css);
  };

  const handleSave = async () => {
    if (isOtherProject || viewSettingsStatus !== 'success' || cssLoadStatus !== 'success') {
      return;
    }

    try {
      setError(null);
      setSaveLoading(true);
      await postCSSContents(draftCss, true);
      setSavedCss(draftCss);
    } catch (saveError) {
      setError(maybeAxiosError(saveError));
    } finally {
      setSaveLoading(false);
    }
  };

  const handleClose = () => {
    if (saveLoading) {
      return;
    }
    if (isDirty) {
      setConfirmDiscard(true);
      return;
    }
    exampleRequestId.current++;
    onClose();
  };

  const handleDiscard = () => {
    exampleRequestId.current++;
    setConfirmDiscard(false);
    onClose();
  };

  // Load the latest CSS from the server whenever the modal opens, and ignore stale responses on close.
  useEffect(() => {
    let isCancelled = false;

    async function fetchServerCSS() {
      if (isOpen) {
        try {
          setError(null);
          setIsOtherProject(false);
          setExampleLoading(false);
          setCssLoadStatus('loading');
          const css = await getCSSContents();
          if (isCancelled) {
            return;
          }
          setSavedCss(css);
          setDraftCss(css);
          setCssLoadStatus('success');
        } catch (_error) {
          if (isCancelled) {
            return;
          }
          setSavedCss('');
          setDraftCss('');
          setCssLoadStatus('error');
          setError('Failed to load CSS from server');
        }
      }
    }
    fetchServerCSS();

    return () => {
      isCancelled = true;
      exampleRequestId.current++;
    };
  }, [isOpen]);

  return (
    <>
      <Modal
        title='Edit CSS override'
        isOpen={isOpen}
        onClose={handleClose}
        showCloseButton
        showBackdrop
        bodyElements={
          <div className={style.editorBody}>
            <Suspense fallback={<Panel.Loader isLoading />}>
              {/* an editor in use does not take the loaded CSS, so it is only there once the CSS is */}
              {cssLoadStatus !== 'loading' && (
                <CodeEditor language='css' value={draftCss} onChange={handleDraftChange} />
              )}
            </Suspense>
            <Panel.Loader isLoading={cssLoadStatus === 'loading'} />
          </div>
        }
        footerElements={
          <div className={style.column}>
            {isOtherProject ? (
              <OtherProjectWarning />
            ) : isOverrideEnabled ? (
              <Help>
                Saved changes apply immediately to all open views. Keep a view open to see your changes as you work.
                <br />
                Invalid CSS will be refused by the browser.
              </Help>
            ) : (
              <Info type='warning'>
                CSS override is OFF, views do not use this stylesheet. Saving will turn the override on.
              </Info>
            )}
            {error && <Panel.Error className={style.right}>{`Error: ${error}`}</Panel.Error>}
            <Panel.InlineElements align='apart' className={style.editorActions}>
              <Button
                variant='ghosted-white'
                onClick={handleLoadExample}
                disabled={isOtherProject || saveLoading || exampleLoading || cssLoadStatus === 'loading'}
                loading={exampleLoading}
              >
                Load example CSS
              </Button>
              <Panel.InlineElements>
                <Button variant='subtle-white' onClick={handleClose} disabled={saveLoading}>
                  Cancel
                </Button>
                <Button
                  variant='primary'
                  onClick={handleSave}
                  disabled={
                    isOtherProject ||
                    viewSettingsStatus !== 'success' ||
                    cssLoadStatus !== 'success' ||
                    saveLoading ||
                    exampleLoading ||
                    (!isDirty && isOverrideEnabled)
                  }
                  loading={saveLoading}
                >
                  {isOverrideEnabled ? 'Save changes' : 'Save and enable'}
                </Button>
              </Panel.InlineElements>
            </Panel.InlineElements>
          </div>
        }
      />
      <ConfirmDialog
        isOpen={confirmDiscard}
        onClose={() => setConfirmDiscard(false)}
        title='Discard changes'
        confirmLabel='Discard changes'
        onConfirm={handleDiscard}
      >
        You have unsaved changes to the CSS override. Close the editor and discard them?
      </ConfirmDialog>
    </>
  );
}
