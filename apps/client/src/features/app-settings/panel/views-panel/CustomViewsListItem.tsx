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
import { openLink } from '../../../../common/utils/linkUtils';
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
  // the page of a view cannot read the cookie, so the link carries the token it connects with
  const { copied, flagCopied } = useCopiedFlag();
  // browsers only copy over https or on localhost, elsewhere the link is given to copy by hand
  const [linkToCopy, setLinkToCopy] = useState<string | null>(null);

  const handlePreview = async () => {
    // the browser only opens a tab in the click, so it opens first and goes to the link when it is made
    // electron opens the link in the desktop browser through the main process, it has no tab to prepare
    const tab = isElectron ? null : window.open('about:blank');
    if (!isElectron && !tab) {
      onError('Allow pop-ups to preview this view');
      return;
    }
    try {
      const link = await createViewLink(slug);
      if (tab) {
        // the view is sandboxed and untrusted, it gets no handle back to this page
        tab.opener = null;
        tab.location.href = link;
      } else {
        openLink(link);
      }
    } catch (error) {
      tab?.close();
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
      <td className={style.urlCell}>{getViewUrl(slug)}</td>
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
