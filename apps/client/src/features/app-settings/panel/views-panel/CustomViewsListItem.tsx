import { useState } from 'react';
import { IoCheckmark, IoCopyOutline, IoDownloadOutline, IoOpenOutline, IoTrash } from 'react-icons/io5';

import { downloadCustomView } from '../../../../common/api/customViews';
import { maybeAxiosError } from '../../../../common/api/utils';
import Button from '../../../../common/components/buttons/Button';
import IconButton from '../../../../common/components/buttons/IconButton';
import Dialog from '../../../../common/components/dialog/Dialog';
import { useCopiedFlag } from '../../../../common/hooks/useCopiedFlag';
import { useElectronEvent } from '../../../../common/hooks/useElectronEvent';
import { safeCopyPendingToClipboard } from '../../../../common/utils/copyToClipboard';
import { isLoopbackAddress, openLink } from '../../../../common/utils/linkUtils';
import { cx } from '../../../../common/utils/styleUtils';
import { serverURL } from '../../../../externals';
import * as Panel from '../../panel-utils/PanelUtils';
import { createViewLink, getViewUrl } from './customViews.utils';

import style from './CustomViews.module.scss';

interface CustomViewsListItemProps {
  slug: string;
  index: number;
  onDelete: (slug: string) => void;
  onError: (message: string) => void;
}

export default function CustomViewsListItem({ slug, index, onDelete, onError }: CustomViewsListItemProps) {
  const { isElectron } = useElectronEvent();
  // the link is for a screen without a login, so it carries a token
  const { copied, flagCopied } = useCopiedFlag();
  const isLoopback = isLoopbackAddress(new URL(serverURL).hostname);
  const showLoopbackWarning = isLoopback && copied;
  // browsers only copy over https or on localhost, elsewhere the link is given to copy by hand
  const [linkToCopy, setLinkToCopy] = useState<string | null>(null);

  const handlePreview = async () => {
    // the view gets the rights of this login. It is sandboxed and untrusted, and gets no handle back to this page
    if (!isElectron) {
      window.open(getViewUrl(slug), '_blank', 'noopener');
      return;
    }
    // electron opens the desktop browser, which has no login
    try {
      openLink(await createViewLink(slug));
    } catch (error) {
      onError(maybeAxiosError(error));
    }
  };

  const handleCopy = async () => {
    // the copy starts in the click, Safari only allows it there
    const pendingLink = createViewLink(slug);
    const isCopied = await safeCopyPendingToClipboard(pendingLink);
    if (!isCopied) {
      // the link may have failed, or the clipboard refused it: the link tells which
      try {
        setLinkToCopy(await pendingLink);
      } catch (error) {
        onError(maybeAxiosError(error));
      }
      return;
    }

    flagCopied();
  };

  const handleDownload = async () => {
    try {
      await downloadCustomView(slug);
    } catch (error) {
      onError(maybeAxiosError(error));
    }
  };

  return (
    <tr>
      <td>{slug}</td>
      <td className={style.urlCell}>
        <div className={style.urlOrWarning}>
          <span className={cx([showLoopbackWarning && style.hidden])}>{getViewUrl(slug)}</span>
          {isLoopback && (
            <span className={cx([style.loopbackWarning, !showLoopbackWarning && style.hidden])}>
              Links made here only work on this computer.
            </span>
          )}
        </div>
      </td>
      <td className={style.actionsCell}>
        <Panel.InlineElements relation='inner' align='end' className={style.actionsGroup}>
          <IconButton
            variant='ghosted-white'
            onClick={handlePreview}
            aria-label='Preview custom view'
            data-testid={`custom-view__preview_${index}`}
          >
            <IoOpenOutline />
          </IconButton>
          <IconButton
            variant='ghosted-white'
            onClick={handleCopy}
            aria-label='Copy custom view link'
            data-testid={`custom-view__copy_${index}`}
          >
            {copied ? <IoCheckmark /> : <IoCopyOutline />}
          </IconButton>
          <IconButton
            variant='ghosted-white'
            onClick={handleDownload}
            aria-label='Download custom view'
            data-testid={`custom-view__download_${index}`}
          >
            <IoDownloadOutline />
          </IconButton>
          <IconButton
            variant='ghosted-destructive'
            onClick={() => onDelete(slug)}
            aria-label='Delete custom view'
            data-testid={`custom-view__delete_${index}`}
          >
            <IoTrash />
          </IconButton>
        </Panel.InlineElements>
        <Dialog
          isOpen={linkToCopy !== null}
          onClose={() => setLinkToCopy(null)}
          title='Copy custom view link'
          showBackdrop
          showCloseButton
          bodyElements={
            <div className={style.manualCopy}>
              The browser did not allow copying. Click the link to select it, then copy it.
              <span className={style.manualLink}>{linkToCopy}</span>
            </div>
          }
          footerElements={
            <Button size='large' onClick={() => setLinkToCopy(null)}>
              Close
            </Button>
          }
        />
      </td>
    </tr>
  );
}
