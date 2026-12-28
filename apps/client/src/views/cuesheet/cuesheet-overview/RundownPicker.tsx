import { MaybeString, ProjectRundown } from 'ontime-types';

import Select from '../../../common/components/select/Select';
import { FOLLOW_LOADED_RUNDOWN_ID } from '../useCuesheetRundownSelection';

import style from './RundownPicker.module.scss';

interface RundownPickerProps {
  /** the rundown on screen, also when the selection follows the loaded one */
  title: string;
  selectedRundownId: MaybeString;
  loadedRundownId: string;
  setSelectedRundownId: (rundownId: string) => void;
  projectRundowns: ProjectRundown[];
  disabled: boolean;
}

export default function RundownPicker({
  title,
  selectedRundownId,
  loadedRundownId,
  setSelectedRundownId,
  projectRundowns,
  disabled,
}: RundownPickerProps) {
  'use memo';
  const options = projectRundowns.map(({ id, title }) => ({
    value: id,
    label: loadedRundownId === id ? `${title} (loaded)` : title,
  }));
  options.unshift({ value: FOLLOW_LOADED_RUNDOWN_ID, label: 'Follow loaded' });

  return (
    <div className={style.picker} title={disabled ? `${title}. Another rundown can be opened in Edit` : title}>
      <Select
        aria-label={`Rundown: ${title}`}
        value={selectedRundownId ?? undefined}
        valueLabel={title || 'Untitled'}
        options={options}
        onValueChange={(value) => {
          if (value) setSelectedRundownId(value);
        }}
        disabled={disabled}
        triggerClassName={style.trigger}
      />
    </div>
  );
}
