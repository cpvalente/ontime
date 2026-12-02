import type { SharedAction, SharedFilter } from 'ontime-types';
import { useState } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';

import { addAction, addFilter, editAction, editFilter } from '../../../../common/api/automation';
import { maybeAxiosError } from '../../../../common/api/utils';
import Button from '../../../../common/components/buttons/Button';
import Info from '../../../../common/components/info/Info';
import Input from '../../../../common/components/input/input/Input';
import Modal from '../../../../common/components/modal/Modal';
import useAutomationSettings from '../../../../common/hooks-query/useAutomationSettings';
import * as Panel from '../../panel-utils/PanelUtils';
import type { AutomationFormValues } from './automationUtils';
import FilterConditions from './FilterConditions';
import OutputList from './OutputList';

import style from './AutomationForm.module.scss';

const formId = 'shared-item-form';

/** without an item, the form creates a new one */
export type SharedItem = { kind: 'filter'; item?: SharedFilter } | { kind: 'action'; item?: SharedAction };

interface SharedItemFormProps {
  shared: SharedItem;
  usedBy: number;
  onClose: () => void;
}

/** Creates or edits a shared filter or action, reusing the automation editor's rows on the parts of its form it needs */
export default function SharedItemForm({ shared, usedBy, onClose }: SharedItemFormProps) {
  const { refetch } = useAutomationSettings();
  const [submitError, setSubmitError] = useState<string>();

  const form = useForm<AutomationFormValues>({
    mode: 'onChange',
    defaultValues: {
      title: shared.item?.title ?? '',
      triggers: [],
      filterId: null,
      filterRule: shared.kind === 'filter' ? (shared.item?.rule ?? 'all') : 'all',
      filters: shared.kind === 'filter' ? (shared.item?.conditions ?? []) : [],
      actionId: null,
      outputs: shared.kind === 'action' ? (shared.item?.outputs ?? []) : [],
    },
  });
  const {
    control,
    handleSubmit,
    register,
    formState: { errors, isSubmitting, isDirty, isValid },
  } = form;
  const conditions = useFieldArray({ name: 'filters', control });
  const outputs = useFieldArray({ name: 'outputs', control });

  const onSubmit = async ({ title, filterRule, filters, outputs }: AutomationFormValues) => {
    setSubmitError(undefined);
    try {
      if (shared.kind === 'filter') {
        const filter = { title, rule: filterRule, conditions: filters };
        await (shared.item ? editFilter(shared.item.id, filter) : addFilter(filter));
      } else {
        const action = { title, outputs };
        await (shared.item ? editAction(shared.item.id, action) : addAction(action));
      }
      onClose();
    } catch (error) {
      setSubmitError(maybeAxiosError(error));
    } finally {
      refetch();
    }
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      showBackdrop
      showCloseButton
      size='large'
      title={`${shared.item ? 'Edit' : 'New'} shared ${shared.kind}`}
      bodyElements={
        <form id={formId} onSubmit={handleSubmit(onSubmit)} className={style.form}>
          {usedBy > 0 && (
            <Info>
              Used by {usedBy === 1 ? '1 automation' : `${usedBy} automations`}, changes apply to all of them.
            </Info>
          )}
          <label className={style.titleField}>
            Title
            <Input {...register('title', { required: { value: true, message: 'Required field' } })} fluid />
            <Panel.Error>{errors.title?.message}</Panel.Error>
          </label>
          <section className={style.section}>
            {shared.kind === 'filter' ? (
              <FilterConditions form={form} conditions={conditions} />
            ) : (
              <OutputList form={form} outputs={outputs} />
            )}
          </section>
        </form>
      }
      footerElements={
        <>
          {submitError && <Panel.Error>{submitError}</Panel.Error>}
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant='primary'
            type='submit'
            form={formId}
            disabled={isSubmitting || !isDirty || !isValid}
            loading={isSubmitting}
          >
            Save
          </Button>
        </>
      }
    />
  );
}
