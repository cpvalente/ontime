import { Toggle } from '@base-ui/react/toggle';
import { ToggleGroup } from '@base-ui/react/toggle-group';
import { Toolbar } from '@base-ui/react/toolbar';

import { cx } from '../../utils/styleUtils';
import Tooltip from '../tooltip/Tooltip';

import style from './SegmentedControl.module.scss';

interface SegmentedControlProps<T extends string> {
  value: T;
  options: { value: T; label: string; tooltip?: string }[];
  onChange: (value: T) => void;
  disabled?: boolean;
  /** primary for a mode of the app, subtle for how something is laid out */
  variant?: 'primary' | 'subtle';
}

/** Chooses one of a few options, has to be inside a Toolbar */
export default function SegmentedControl<T extends string>({
  value,
  options,
  onChange,
  disabled,
  variant = 'primary',
}: SegmentedControlProps<T>) {
  const handleChange = (pressed: T[]) => {
    // pressing the current option would leave none
    const newValue = pressed.at(0);
    if (newValue) onChange(newValue);
  };

  return (
    <ToggleGroup
      value={[value]}
      onValueChange={handleChange}
      disabled={disabled}
      className={cx([style.group, style[variant]])}
    >
      {options.map((option) => {
        const button = (
          <Toolbar.Button key={option.value} render={<Toggle />} value={option.value} className={style.option}>
            {option.label}
          </Toolbar.Button>
        );
        if (!option.tooltip) return button;
        return <Tooltip key={option.value} text={option.tooltip} render={button} />;
      })}
    </ToggleGroup>
  );
}
