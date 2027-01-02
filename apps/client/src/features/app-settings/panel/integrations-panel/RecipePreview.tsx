import type { AutomationDTO } from 'ontime-types';
import { useEffect } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';

import * as Panel from '../../panel-utils/PanelUtils';
import AutomationTriggers from './AutomationTriggers';
import { type AutomationFormValues, findRepeatedCycles, toFormValues } from './automationUtils';
import FilterConditions from './FilterConditions';
import FormSection from './FormSection';
import OutputList from './OutputList';

import style from './RecipeEditor.module.scss';

const noop = () => {};

/** The automation the recipe form would create, in the automation editor with every edit disabled */
export default function RecipePreview({ automation }: { automation: AutomationDTO }) {
  const form = useForm<AutomationFormValues>({ defaultValues: toFormValues(automation) });
  const conditions = useFieldArray({ name: 'filters', control: form.control });
  const outputs = useFieldArray({ name: 'outputs', control: form.control });
  const { reset } = form;

  const serialised = JSON.stringify(automation);
  useEffect(() => {
    reset(toFormValues(JSON.parse(serialised)));
  }, [reset, serialised]);

  const triggerRows = form.watch('triggers').map((row) => ({ ...row, key: row.cycle }));

  return (
    <fieldset disabled inert className={style.preview} aria-label='Resulting automation'>
      <div>
        <Panel.Title>Preview</Panel.Title>
        <Panel.Description>The automation this recipe creates. You can edit it once it is created.</Panel.Description>
      </div>

      <AutomationTriggers
        rows={triggerRows}
        repeatedRows={findRepeatedCycles(triggerRows)}
        onAdd={noop}
        onRemove={noop}
        onCycleChange={noop}
      />

      <FormSection title='Filter' description='What must be true about the event.'>
        <FilterConditions form={form} conditions={conditions} />
      </FormSection>

      <FormSection title='Action' description='What is sent, in this order.'>
        <OutputList form={form} outputs={outputs} />
      </FormSection>
    </fieldset>
  );
}
