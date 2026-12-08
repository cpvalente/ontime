import { Automation, AutomationDTO, TimerLifeCycle } from 'ontime-types';
import type { KeyboardEvent } from 'react';
import { useEffect, useState } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';

import { addAutomation, editAutomation } from '../../../../common/api/automation';
import { maybeAxiosError } from '../../../../common/api/utils';
import Button from '../../../../common/components/buttons/Button';
import Input from '../../../../common/components/input/input/Input';
import Modal from '../../../../common/components/modal/Modal';
import useAutomationSettings from '../../../../common/hooks-query/useAutomationSettings';
import * as Panel from '../../panel-utils/PanelUtils';
import AutomationTriggers, { SectionLabel } from './AutomationTriggers';
import {
  type AutomationFormValues,
  cycles,
  findRepeatedCycles,
  isAutomation,
  toAutomationDTO,
  toFormValues,
} from './automationUtils';
import FilterConditions from './FilterConditions';
import OutputList from './OutputList';

import style from './AutomationForm.module.scss';

const formId = 'automation-form';

interface AutomationFormProps {
  automation: Automation | AutomationDTO;
  onClose: () => void;
}

export default function AutomationForm({ automation, onClose }: AutomationFormProps) {
  const isEdit = isAutomation(automation);
  const { refetch } = useAutomationSettings();
  const [submitError, setSubmitError] = useState<string>();
  // saving with enter keeps the editor open, later saves must edit what the first one created
  const [createdId, setCreatedId] = useState<string>();

  const automationId = isEdit ? automation.id : createdId;

  const form = useForm<AutomationFormValues>({
    mode: 'onChange',
    defaultValues: toFormValues(automation),
    resetOptions: {
      keepDirtyValues: true,
    },
  });

  const {
    control,
    handleSubmit,
    register,
    reset,
    setFocus,
    watch,
    formState: { errors, isSubmitting, isDirty, isValid },
  } = form;

  const {
    fields: fieldTriggers,
    append: appendTrigger,
    remove: removeTrigger,
    update: updateTrigger,
  } = useFieldArray({
    name: 'triggers',
    control,
  });

  const conditions = useFieldArray({ name: 'filters', control });
  const outputs = useFieldArray({ name: 'outputs', control });

  // give initial focus to the title field
  useEffect(() => {
    setFocus('title');
  }, [setFocus]);

  const triggerRows = watch('triggers').map((row, index) => ({ ...row, key: fieldTriggers[index]?.id ?? index }));
  const repeatedTriggers = findRepeatedCycles(triggerRows);

  const handleAddTrigger = () => {
    const unused = cycles.find(({ value }) => !triggerRows.some((row) => row.cycle === value))?.value;
    appendTrigger({ cycle: unused ?? TimerLifeCycle.onLoad, skipOnResume: false });
  };

  const save = async (values: AutomationFormValues, shouldClose: boolean) => {
    setSubmitError(undefined);
    const automationValues = toAutomationDTO(values);
    try {
      const saved = automationId
        ? await editAutomation(automationId, { id: automationId, ...automationValues })
        : await addAutomation(automationValues);
      if (shouldClose) {
        onClose();
        return;
      }
      setCreatedId(saved.id);
      reset(values);
    } catch (error) {
      setSubmitError(maybeAxiosError(error));
    } finally {
      refetch();
    }
  };

  const canSubmit = !isSubmitting && isDirty && isValid && repeatedTriggers.size === 0;

  /** enter in a text field saves and keeps the editor open, the save button closes it */
  const handleKeyDown = (event: KeyboardEvent<HTMLFormElement>) => {
    if (event.key !== 'Enter' || event.defaultPrevented || !(event.target instanceof HTMLInputElement)) return;
    event.preventDefault();
    if (canSubmit) handleSubmit((values) => save(values, false))();
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      showBackdrop
      showCloseButton
      size='large'
      title={automationId ? 'Edit automation' : 'Create automation'}
      bodyElements={
        <form
          id={formId}
          onSubmit={handleSubmit((values) => save(values, true))}
          onKeyDown={handleKeyDown}
          className={style.form}
        >
          <label className={style.titleField}>
            Title
            <Input
              {...register('title', { required: { value: true, message: 'Required field' } })}
              fluid
              placeholder='Automation title'
            />
            <Panel.Error>{errors.title?.message}</Panel.Error>
          </label>

          <AutomationTriggers
            automationId={automationId}
            rows={triggerRows}
            repeatedRows={repeatedTriggers}
            onAdd={handleAddTrigger}
            onRemove={removeTrigger}
            onCycleChange={(index, cycle) => updateTrigger(index, { ...triggerRows[index], cycle })}
            onSkipOnResumeChange={(index, skipOnResume) =>
              updateTrigger(index, { ...triggerRows[index], skipOnResume })
            }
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
        </form>
      }
      footerElements={
        <>
          {submitError && <Panel.Error>{submitError}</Panel.Error>}
          <Button onClick={onClose}>Cancel</Button>
          <Button variant='primary' type='submit' form={formId} disabled={!canSubmit} loading={isSubmitting}>
            Save automation
          </Button>
        </>
      }
    />
  );
}
