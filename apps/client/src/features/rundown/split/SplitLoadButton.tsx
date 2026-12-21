import { Toolbar } from '@base-ui/react/toolbar';
import { useDisclosure } from '@mantine/hooks';
import { isPlaybackActive } from 'ontime-utils';

import { logAxiosError } from '../../../common/api/utils';
import Button from '../../../common/components/buttons/Button';
import LoadRundownDialog from '../../../common/components/dialog/LoadRundownDialog';
import { useMutateProjectRundowns, useProjectRundowns } from '../../../common/hooks-query/useProjectRundowns';
import { runtimeStore } from '../../../common/stores/runtime';
import { useSplitRundown } from '../../../views/editor/useSplitRundown';

/** Loads the rundown of the split side, the one loaded before takes its place */
export default function SplitLoadButton() {
  const { data } = useProjectRundowns();
  const { load } = useMutateProjectRundowns();
  const { splitRundownId, setSplitRundownId } = useSplitRundown();
  const [isConfirming, confirmHandlers] = useDisclosure();

  const loadSplit = async () => {
    confirmHandlers.close();
    if (!splitRundownId) return;
    // the list already has the new loaded rundown when the request resolves
    const previouslyLoaded = data.loaded;
    try {
      await load(splitRundownId);
      setSplitRundownId(previouslyLoaded);
    } catch (error) {
      logAxiosError('Failed to load rundown', error);
    }
  };

  const requestLoad = () => {
    // read on click, the header does not need to follow playback
    if (isPlaybackActive(runtimeStore.getState().timer.playback)) {
      confirmHandlers.open();
    } else {
      loadSplit();
    }
  };

  return (
    <>
      <Toolbar.Button render={<Button />} disabled={splitRundownId === data.loaded} onClick={requestLoad}>
        Load
      </Toolbar.Button>
      <LoadRundownDialog isOpen={isConfirming} onClose={confirmHandlers.close} onConfirm={loadSplit} />
    </>
  );
}
