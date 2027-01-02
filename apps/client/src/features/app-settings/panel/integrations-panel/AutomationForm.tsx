import { Automation, AutomationDTO, TimerLifeCycle } from 'ontime-types';
import { useEffect, useState } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';

import { addAutomation, editAutomation } from '../../../../common/api/automation';
import { maybeAxiosError } from '../../../../common/api/utils';
import Button from '../../../../common/components/buttons/Button';
import Input from '../../../../common/components/input/input/Input';
import Modal from '../../../../common/components/modal/Modal';
import useAutomationSettings from '../../../../common/hooks-query/useAutomationSettings';
import * as Panel from '../../panel-utils/PanelUtils';
import AutomationTriggers from './AutomationTriggers';
import {
  type AutomationFormValues,
  cycles,
  exitFieldOnEnter,
  findRepeatedCycles,
  isAutomation,
  toAutomationDTO,
  toFormValues,
} from './automationUtils';
import FilterConditions from './FilterConditions';
import FormSection from './FormSection';
import OutputList from './OutputList';

import style from './AutomationForm.module.scss';

const formId = 'automation-form';

interface AutomationFormProps {
  automation: Automation | AutomationDTO;
  onClose: () => void;
}

export default function AutomationForm({ automation, onClose }: AutomationFormProps) {
  const automationId = isAutomation(automation) ? automation.id : undefined;
  const { refetch } = useAutomationSettings();
  const [submitError, setSubmitError] = useState<string>();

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
    setFocus,
    setValue,
    watch,
    formState: { errors, isSubmitting, isDirty, isValid },
  } = form;

  const {
    fields: fieldTriggers,
    append: appendTrigger,
    remove: removeTrigger,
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
    appendTrigger({ cycle: unused ?? TimerLifeCycle.onLoad });
  };

  const save = async (values: AutomationFormValues) => {
    setSubmitError(undefined);
    const automationValues = toAutomationDTO(values);
    try {
      if (automationId) {
        await editAutomation(automationId, { id: automationId, ...automationValues });
      } else {
        await addAutomation(automationValues);
      }
      onClose();
    } catch (error) {
      setSubmitError(maybeAxiosError(error));
    } finally {
      refetch();
    }
  };

  const canSubmit = !isSubmitting && isDirty && isValid && repeatedTriggers.size === 0;

  return (
    <Modal
      isOpen
      onClose={onClose}
      showBackdrop
      showCloseButton
      size='large'
      title={automationId ? 'Edit automation' : 'Create automation'}
      bodyElements={
        <form id={formId} onSubmit={handleSubmit(save)} onKeyDown={exitFieldOnEnter} className={style.form}>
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
            onCycleChange={(index, cycle) => setValue(`triggers.${index}.cycle`, cycle, { shouldDirty: true })}
          />

          <FormSection title='Filter' description='What must be true about the event.'>
            <FilterConditions form={form} conditions={conditions} />
          </FormSection>

          <FormSection title='Action' description='What is sent, in this order.'>
            <OutputList form={form} outputs={outputs} />
          </FormSection>
        </form>
      }
      footerElements={
        <>
          {submitError && <Panel.Error>{submitError}</Panel.Error>}
          <Button variant='subtle-white' onClick={onClose}>
            Cancel
          </Button>
          <Button variant='primary' type='submit' form={formId} disabled={!canSubmit} loading={isSubmitting}>
            Save automation
          </Button>
        </>
      }
    />
  );
}
