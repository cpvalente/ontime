import { Playback } from 'ontime-types';

import Button from '../../../../common/components/buttons/Button';
import { clearOffsetReset, resetOffset, useOffsetOverview } from '../../../../common/hooks/useSocket';
import { getOffsetState, getOffsetText } from '../../../../common/utils/offset';
import { cx } from '../../../../common/utils/styleUtils';

import style from './OffsetControl.module.scss';

/**
 * How the show runs against the plan, corrected with the add time control above it
 * A reset measures the offset from now, Plan measures it from the plan again
 */
export default function OffsetControl() {
  const { offset, isReset, playback } = useOffsetOverview();

  const isActive = playback !== Playback.Stop && playback !== Playback.Armed;
  const canReset = (playback === Playback.Play || playback === Playback.Pause) && offset !== 0;
  const value = isActive ? offset : null;
  const state = getOffsetState(value) ?? undefined;

  return (
    <div className={style.offset}>
      <div className={style.value} data-state={state}>
        <div className={style.label}>
          <span className={cx([state === 'over' && style.active])}>Over</span>
          {' / '}
          <span className={cx([state === 'under' && style.active])}>Under</span>
          {isReset && <span className={style.dot} title='Measured from the last reset' />}
        </div>
        <div className={style.time} data-testid='offset'>
          {value === 0 ? '0:00' : getOffsetText(value)}
        </div>
      </div>
      {/* before Reset, which keeps its place: a second click on it must not undo the first */}
      {isReset && (
        <Button
          size='small'
          variant='subtle-white'
          title='Measure the offset from the plan again'
          onClick={clearOffsetReset}
        >
          Plan
        </Button>
      )}
      <Button size='small' variant='subtle-white' aria-label='Reset offset' disabled={!canReset} onClick={resetOffset}>
        Reset
      </Button>
    </div>
  );
}
