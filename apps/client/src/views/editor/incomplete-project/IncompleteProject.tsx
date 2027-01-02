import type { ProjectFromJson } from 'ontime-types';

import Button from '../../../common/components/buttons/Button';
import Dialog from '../../../common/components/dialog/Dialog';
import { useDialogStore } from '../../../common/stores/dialogStore';

type LeftOut = ProjectFromJson['leftOut'][number];

const leftOutLabels: Record<Exclude<LeftOut, 'endActions'>, string> = {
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
  // end actions were converted, so they are not missing
  const missing = project.leftOut.filter((part) => part !== 'endActions').map((part) => leftOutLabels[part]);
  const hasInactiveEndActions = project.leftOut.includes('endActions');

  return (
    <Dialog
      isOpen
      onClose={handleClose}
      showBackdrop
      showCloseButton
      title={missing.length > 0 ? 'Project is incomplete' : 'Automations are disabled'}
      bodyElements={
        <>
          {missing.length > 0 && <p>{`"${project.name}" was started without ${listFormat.format(missing)}.`}</p>}
          {hasInactiveEndActions && (
            <p>
              Some events play or load the next event when they end. Automations now do this, but they are disabled in
              this project, so these events will run into overtime. To change this, enable automations in Settings &gt;
              Automations.
            </p>
          )}
        </>
      }
      footerElements={
        <Button size='large' onClick={handleClose}>
          OK
        </Button>
      }
    />
  );
}
