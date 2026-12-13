import { Toolbar } from '@base-ui/react/toolbar';
import { IoClose } from 'react-icons/io5';

import IconButton from '../../../common/components/buttons/IconButton';
import Select from '../../../common/components/select/Select';
import { useProjectRundowns } from '../../../common/hooks-query/useProjectRundowns';
import { useEditorLayout } from '../../../views/editor/useEditorLayout';

/** Chooses the rundown on the right of the split editor */
export default function SplitRundownPicker() {
  const { data } = useProjectRundowns();
  const { splitRundownId, setSplitRundownId } = useEditorLayout();

  const options = data.rundowns.map((rundown) => ({ value: rundown.id, label: rundown.title }));

  return (
    <Select
      aria-label='Rundown'
      options={options}
      value={splitRundownId}
      onValueChange={(rundownId) => setSplitRundownId(rundownId)}
    />
  );
}

/** Closes the split, in place of the rundown menu of the right side */
export function SplitCloseButton({ className }: { className?: string }) {
  const { setSplitRundownId } = useEditorLayout();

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
