import type { AutomationDTO } from 'ontime-types';
import { useEffect } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';

import AutomationTriggers, { SectionLabel } from './AutomationTriggers';
import { type AutomationFormValues, findRepeatedCycles, toFormValues } from './automationUtils';
import FilterConditions from './FilterConditions';
import OutputList from './OutputList';

import style from './AutomationForm.module.scss';
import previewStyle from './RecipeEditor.module.scss';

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
    <fieldset disabled inert className={previewStyle.preview} aria-label='Resulting automation'>
      <AutomationTriggers
        rows={triggerRows}
        repeatedRows={findRepeatedCycles(triggerRows)}
        onAdd={noop}
        onRemove={noop}
        onCycleChange={noop}
        onSkipOnResumeChange={noop}
      />

      <section className={style.section}>
        <div className={style.sectionHeader}>
          <SectionLabel text='What must be true about the event. An empty filter lets every event through.'>
            Filter
          </SectionLabel>
        </div>
        <FilterConditions form={form} conditions={conditions} />
      </section>

      <section className={style.section}>
        <div className={style.sectionHeader}>
          <SectionLabel text='What is sent, in this order.'>Action</SectionLabel>
        </div>
        <OutputList form={form} outputs={outputs} />
      </section>
    </fieldset>
  );
}
