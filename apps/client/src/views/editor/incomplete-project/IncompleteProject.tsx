import type { ProjectFromJson } from 'ontime-types';

import Button from '../../../common/components/buttons/Button';
import Dialog from '../../../common/components/dialog/Dialog';
import { useDialogStore } from '../../../common/stores/dialogStore';

const leftOutLabels: Record<ProjectFromJson['leftOut'][number], string> = {
  logo: 'the logo',
  css: 'the CSS override',
  translations: 'the custom translations',
  unreadable: 'some damaged data',
};

const listFormat = new Intl.ListFormat('en');

/**
 * Says what a project started from a JSON file does not have
 */
export default function IncompleteProject() {
  const project = useDialogStore((state) => state.incompleteProject);
  const setIncompleteProject = useDialogStore((state) => state.setIncompleteProject);

  if (!project) return null;

  const handleClose = () => setIncompleteProject(null);

  return (
    <Dialog
      isOpen
      onClose={handleClose}
      showBackdrop
      showCloseButton
      title='Project is incomplete'
      bodyElements={`"${project.name}" was started without ${listFormat.format(project.leftOut.map((part) => leftOutLabels[part]))}.`}
      footerElements={
        <Button size='large' onClick={handleClose}>
          OK
        </Button>
      }
    />
  );
}
