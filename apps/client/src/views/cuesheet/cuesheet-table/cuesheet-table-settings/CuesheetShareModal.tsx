import { useDisclosure } from '@mantine/hooks';
import { OntimeView } from 'ontime-types';

import Button from '../../../../common/components/buttons/Button';
import RotatedLink from '../../../../common/components/icons/RotatedLink';
import Modal from '../../../../common/components/modal/Modal';
import { useRundownScope } from '../../../../common/context/RundownScopeContext';
import useInfo from '../../../../common/hooks-query/useInfo';
import { useProjectRundowns } from '../../../../common/hooks-query/useProjectRundowns';
import useUrlPresets from '../../../../common/hooks-query/useUrlPresets';
import GenerateLinkFormExport from '../../../../features/sharing/GenerateLinkFormExport';

interface CuesheetShareModalProps {
  /** the trigger is an item of the options */
  inMenu?: boolean;
}

function CuesheetShareModal({ inMenu }: CuesheetShareModalProps) {
  const { data: infoData } = useInfo();
  const { data: urlPresetData } = useUrlPresets();
  const { rundownId, followsLoaded } = useRundownScope();
  const { data: projectRundowns } = useProjectRundowns();
  const [isOpen, handler] = useDisclosure();

  // Don't render the modal content until it's open and data is loaded
  const showModalContent = isOpen && infoData && urlPresetData;

  return (
    <>
      <Button
        variant={inMenu ? 'subtle' : 'ghosted-white'}
        size={inMenu ? 'small' : 'medium'}
        fluid={inMenu}
        onClick={handler.open}
      >
        <RotatedLink />
        Share...
      </Button>
      <Modal
        isOpen={isOpen}
        onClose={handler.close}
        title='Share cuesheet view'
        showBackdrop
        showCloseButton
        bodyElements={
          showModalContent ? (
            <GenerateLinkFormExport
              lockedPath={{ value: OntimeView.Cuesheet, label: 'Cuesheet' }}
              pickedRundown={followsLoaded ? undefined : projectRundowns.rundowns.find(({ id }) => id === rundownId)}
            />
          ) : null
        }
      />
    </>
  );
}

export default CuesheetShareModal;
