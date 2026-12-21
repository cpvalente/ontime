import Button from '../buttons/Button';
import Dialog from './Dialog';

interface LoadRundownDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

export default function LoadRundownDialog({ isOpen, onClose, onConfirm }: LoadRundownDialogProps) {
  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      title='Load rundown'
      showBackdrop
      showCloseButton
      bodyElements={
        <>
          The current playback will be stopped. <br /> Are you sure?
        </>
      }
      footerElements={
        <>
          <Button size='large' onClick={onClose}>
            Cancel
          </Button>
          <Button variant='primary' size='large' onClick={onConfirm}>
            Load rundown
          </Button>
        </>
      }
    />
  );
}
