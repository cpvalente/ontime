import { Toolbar } from '@base-ui/react/toolbar';
import { IoClose } from 'react-icons/io5';

import IconButton from '../../../common/components/buttons/IconButton';
import Select from '../../../common/components/select/Select';
import { useProjectRundowns } from '../../../common/hooks-query/useProjectRundowns';
import { useSplitRundown } from '../../../views/editor/useSplitRundown';

export default function SplitRundownPicker() {
  const { data } = useProjectRundowns();
  const { splitRundownId, setSplitRundownId } = useSplitRundown();

  const options = data.rundowns.map((rundown) => ({ value: rundown.id, label: rundown.title }));

  return (
    <Select
      aria-label='Rundown'
      options={options}
      // a long title gives way to the close button
      triggerStyle={{ minWidth: 0 }}
      value={splitRundownId}
      onValueChange={(rundownId) => setSplitRundownId(rundownId)}
    />
  );
}

export function SplitCloseButton({ className }: { className?: string }) {
  const { setSplitRundownId } = useSplitRundown();

  return (
    <div className={className}>
      <Toolbar.Button
        render={<IconButton variant='subtle-white' aria-label='Close split' />}
        onClick={() => setSplitRundownId(null)}
      >
        <IoClose />
      </Toolbar.Button>
    </div>
  );
}
