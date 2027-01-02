import type { FilterCondition, FilterRule } from 'ontime-types';
import { evaluateCondition, getPropertyFromPath, isValidCondition, testConditions } from 'ontime-utils';
import { IoCheckmark, IoClose } from 'react-icons/io5';

import { useRuntimeStore } from '../../../../common/stores/runtime';
import { cx } from '../../../../common/utils/styleUtils';

import style from './AutomationForm.module.scss';

interface FilterCheckProps {
  conditions: FilterCondition[];
  rule: FilterRule;
  /** without labels, only the overall result is shown */
  fieldLabels?: Map<string, string>;
}

/** Tests the filter against the runtime state as it is now */
export default function FilterCheck({ conditions, rule, fieldLabels }: FilterCheckProps) {
  const store = useRuntimeStore((state) => state);

  const results = !fieldLabels
    ? []
    : conditions.map((condition) => ({
        label: fieldLabels.get(condition.field) ?? 'No field selected',
        current: isValidCondition(condition)
          ? formatValue(getPropertyFromPath(condition.field, store))
          : 'invalid condition',
        passes: evaluateCondition(condition, store),
      }));
  const passes = testConditions(conditions, rule, store);

  return (
    <aside className={style.side} aria-label='Check against now'>
      <div className={style.sideTitle}>Check against now</div>
      <Verdict passes={passes} />
      {results.map(({ label, current, passes }, index) => (
        <div key={index} className={style.sideRow}>
          <span className={passes ? style.pass : style.fail}>{passes ? <IoCheckmark /> : <IoClose />}</span>
          <span className={style.checkField}>{label}</span>
          <span className={style.checkValue}>{current}</span>
        </div>
      ))}
    </aside>
  );
}

function Verdict({ passes }: { passes: boolean }) {
  return (
    <span className={cx([style.checkVerdict, passes ? style.pass : style.fail])}>
      {passes ? <IoCheckmark /> : <IoClose />}
      {passes ? 'Passes now' : 'Does not pass now'}
    </span>
  );
}

function formatValue(value: unknown): string {
  if (value === undefined || value === null || value === '') return 'no value';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}
