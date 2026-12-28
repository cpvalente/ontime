import { Toggle } from '@base-ui/react/toggle';
import { ToggleGroup } from '@base-ui/react/toggle-group';

import { AppMode } from '../../../ontimeConfig';

import style from './ModeSwitch.module.scss';

interface ModeSwitchProps {
  mode: AppMode;
  setMode: (mode: AppMode) => void;
  /** what Run does here, or why it is disabled */
  runTitle: string;
  isRunDisabled?: boolean;
}

export default function ModeSwitch({ mode, setMode, runTitle, isRunDisabled }: ModeSwitchProps) {
  const handleChange = (value: AppMode[]) => {
    // pressing the current mode would leave none
    const newMode = value.at(0);
    if (newMode) setMode(newMode);
  };

  return (
    <ToggleGroup value={[mode]} onValueChange={handleChange} className={style.modes}>
      <Toggle value={AppMode.Edit} className={style.mode} title='Arrange the rundown'>
        Edit
      </Toggle>
      <Toggle value={AppMode.Run} className={style.mode} title={runTitle} disabled={isRunDisabled}>
        Run
      </Toggle>
    </ToggleGroup>
  );
}
