import { AutomationFilter, FilterRule } from 'ontime-types';
import { useMemo } from 'react';
import type { UseFieldArrayReturn, UseFormReturn } from 'react-hook-form';
import { IoAdd, IoPulse, IoTrash } from 'react-icons/io5';

import Button from '../../../../common/components/buttons/Button';
import IconButton from '../../../../common/components/buttons/IconButton';
import Input from '../../../../common/components/input/input/Input';
import Select from '../../../../common/components/select/Select';
import useCustomFields from '../../../../common/hooks-query/useCustomFields';
import { type AutomationFormValues, makeFieldList, operators } from './automationUtils';
import FilterCheck from './FilterCheck';
import WithSidePanel from './WithSidePanel';

import style from './AutomationForm.module.scss';

interface FilterConditionsProps {
  form: UseFormReturn<AutomationFormValues>;
  conditions: UseFieldArrayReturn<AutomationFormValues, 'filters'>;
}

/** The condition rows of a filter, with the add button and the match rule below them and a check against now beside them */
export default function FilterConditions({ form, conditions }: FilterConditionsProps) {
  const { register, setValue, watch } = form;
  const { fields, append, remove } = conditions;
  const { data: customFields } = useCustomFields();
  const fieldList = useMemo(() => makeFieldList(customFields), [customFields]);
  const fieldLabels = useFieldLabels();
  return (
    <WithSidePanel
      side={<FilterCheck conditions={watch('filters')} rule={watch('filterRule')} fieldLabels={fieldLabels} />}
      toggleLabel={
        <>
          <IoPulse /> Check against now
        </>
      }
    >
      {(toggle) => (
        <>
          {fields.length === 0 && (
            <div className={style.emptyFilter}>
              Empty filter: every event passes, so the action runs each time a trigger fires.
            </div>
          )}
          {fields.map((field, index) => (
            <div key={field.id} className={style.conditionRow}>
              <Select<string | null>
                // need to normalize '' to null for the Select to show the placeholder
                value={watch(`filters.${index}.field`) || null}
                onValueChange={(value) => {
                  if (value === null) return;
                  setValue(`filters.${index}.field`, value, { shouldDirty: true });
                }}
                options={fieldList.map(({ value, label }) => ({
                  value,
                  label,
                  disabled: value === null,
                }))}
                aria-label='Event field'
              />
              <Select
                value={watch(`filters.${index}.operator`)}
                onValueChange={(value: AutomationFilter['operator'] | null) => {
                  if (value === null) return;
                  setValue(`filters.${index}.operator`, value, { shouldDirty: true });
                }}
                options={operators}
                aria-label='Operator'
              />
              <Input
                {...register(`filters.${index}.value`)}
                fluid
                placeholder='<empty / no value>'
                aria-label='Value to match'
              />
              <IconButton aria-label='Remove condition' variant='ghosted-destructive' onClick={() => remove(index)}>
                <IoTrash />
              </IconButton>
            </div>
          ))}
          <div className={style.sectionFooter}>
            <Button variant='ghosted' onClick={() => append({ field: '', operator: 'equals', value: '' })}>
              <IoAdd /> Add condition
            </Button>
            {toggle}
            {fields.length > 1 && (
              <span className={style.matchRule}>
                Match
                <Select<FilterRule>
                  value={watch('filterRule')}
                  onValueChange={(value) => {
                    if (value === null) return;
                    setValue('filterRule', value, { shouldDirty: true });
                  }}
                  options={[
                    { value: 'all', label: 'all' },
                    { value: 'any', label: 'any' },
                  ]}
                  aria-label='Filter rule'
                />
                of these
              </span>
            )}
          </div>
        </>
      )}
    </WithSidePanel>
  );
}

/** The display label of each field path a condition can use */
function useFieldLabels() {
  const { data: customFields } = useCustomFields();
  return useMemo(
    () =>
      new Map(
        makeFieldList(customFields).flatMap(({ value, label }) => (value === null ? [] : [[value, label] as const])),
      ),
    [customFields],
  );
}
