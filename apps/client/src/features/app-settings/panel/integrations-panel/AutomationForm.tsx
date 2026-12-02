import { Automation, AutomationDTO, FilterRule, NormalisedAutomation, TimerLifeCycle } from 'ontime-types';
import type { KeyboardEvent, PropsWithChildren, ReactNode } from 'react';
import { useEffect, useState } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';
import { IoPulse, IoSend } from 'react-icons/io5';

import { addAction, addAutomation, addFilter, editAutomation } from '../../../../common/api/automation';
import { maybeAxiosError } from '../../../../common/api/utils';
import Button from '../../../../common/components/buttons/Button';
import { DropdownMenu } from '../../../../common/components/dropdown-menu/DropdownMenu';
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
import FilterCheck from './FilterCheck';
import FilterConditions from './FilterConditions';
import OutputList from './OutputList';
import OutputTest from './OutputTest';
import SharedItemForm, { type SharedItem } from './SharedItemForm';
import WithSidePanel from './WithSidePanel';

import style from './AutomationForm.module.scss';

const formId = 'automation-form';

interface AutomationFormProps {
  automation: Automation | AutomationDTO;
  onClose: () => void;
}

export default function AutomationForm({ automation, onClose }: AutomationFormProps) {
  const isEdit = isAutomation(automation);
  const { data: automationSettings, refetch } = useAutomationSettings();
  const [submitError, setSubmitError] = useState<string>();
  const [editingShared, setEditingShared] = useState<SharedItem | null>(null);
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
    getValues,
    register,
    reset,
    setFocus,
    setValue,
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
  const filterId = watch('filterId');
  const actionId = watch('actionId');
  const sharedFilter = filterId === null ? undefined : automationSettings.filters[filterId];
  const sharedAction = actionId === null ? undefined : automationSettings.actions[actionId];
  const sharedFilterList = Object.values(automationSettings.filters);
  const sharedActionList = Object.values(automationSettings.actions);

  const handleAddTrigger = () => {
    const unused = cycles.find(({ value }) => !triggerRows.some((row) => row.cycle === value))?.value;
    appendTrigger({ cycle: unused ?? TimerLifeCycle.onLoad, skipOnResume: false });
  };

  const setSharedFilter = (id: string | null) => setValue('filterId', id, { shouldDirty: true });
  const setSharedAction = (id: string | null) => setValue('actionId', id, { shouldDirty: true });

  const copySharedFilter = () => {
    if (!sharedFilter) return;
    setValue('filterRule', sharedFilter.rule, { shouldDirty: true });
    conditions.replace(sharedFilter.conditions);
    setSharedFilter(null);
  };

  const saveSharedFilter = async (title: string) => {
    const saved = await addFilter({ title, rule: getValues('filterRule'), conditions: getValues('filters') });
    await refetch();
    setSharedFilter(saved.id);
  };

  const saveSharedAction = async (title: string) => {
    const saved = await addAction({ title, outputs: getValues('outputs') });
    await refetch();
    setSharedAction(saved.id);
  };

  const copySharedAction = () => {
    if (!sharedAction) return;
    outputs.replace(sharedAction.outputs);
    setSharedAction(null);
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
        <>
          {editingShared && (
            <SharedItemForm
              shared={editingShared}
              usedBy={countAutomationsUsing(automationSettings.automations, editingShared)}
              onClose={() => setEditingShared(null)}
            />
          )}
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
                <div className={style.headerEnd}>
                  {filterId === null && conditions.fields.length > 0 && (
                    <SaveAsShared kind='filter' defaultTitle={watch('title')} onSave={saveSharedFilter} />
                  )}
                  {sharedFilterList.some(({ id }) => id !== filterId) && (
                    <DropdownMenu
                      render={<Button variant='subtle' />}
                      items={sharedFilterList
                        .filter(({ id }) => id !== filterId)
                        .map(({ id, title }) => ({
                          type: 'item' as const,
                          label: title,
                          onClick: () => setSharedFilter(id),
                        }))}
                    >
                      {filterId === null ? 'Use a shared filter' : 'Switch shared filter'}
                    </DropdownMenu>
                  )}
                </div>
              </div>

              {filterId !== null && (
                <WithSidePanel
                  side={sharedFilter && <FilterCheck conditions={sharedFilter.conditions} rule={sharedFilter.rule} />}
                  toggleLabel={
                    <>
                      <IoPulse /> Check against now
                    </>
                  }
                >
                  {(toggle) => (
                    <SharedSource
                      kind='filter'
                      title={sharedFilter?.title}
                      summary={sharedFilter && describeConditions(sharedFilter.conditions.length, sharedFilter.rule)}
                      onCopy={copySharedFilter}
                      onEdit={() => sharedFilter && setEditingShared({ kind: 'filter', item: sharedFilter })}
                      onStop={() => setSharedFilter(null)}
                      narrowEnd={toggle}
                    />
                  )}
                </WithSidePanel>
              )}
              {filterId === null && <FilterConditions form={form} conditions={conditions} />}
            </section>

            <section className={style.section}>
              <div className={style.sectionHeader}>
                <SectionLabel text='What is sent, in this order.'>Action</SectionLabel>
                <div className={style.headerEnd}>
                  {actionId === null && outputs.fields.length > 0 && (
                    <SaveAsShared kind='action' defaultTitle={watch('title')} onSave={saveSharedAction} />
                  )}
                  {sharedActionList.some(({ id }) => id !== actionId) && (
                    <DropdownMenu
                      render={<Button variant='subtle' />}
                      items={sharedActionList
                        .filter(({ id }) => id !== actionId)
                        .map(({ id, title }) => ({
                          type: 'item' as const,
                          label: title,
                          onClick: () => setSharedAction(id),
                        }))}
                    >
                      {actionId === null ? 'Use a shared action' : 'Switch shared action'}
                    </DropdownMenu>
                  )}
                </div>
              </div>

              {actionId !== null && (
                <WithSidePanel
                  side={
                    sharedAction && (
                      <OutputTest
                        overallOnly
                        outputs={sharedAction.outputs.map((output, index) => ({
                          key: `${sharedAction.id}-${index}`,
                          output,
                        }))}
                      />
                    )
                  }
                  toggleLabel={
                    <>
                      <IoSend /> Test action
                    </>
                  }
                >
                  {(toggle) => (
                    <SharedSource
                      kind='action'
                      title={sharedAction?.title}
                      summary={
                        sharedAction &&
                        `Sends ${sharedAction.outputs.length} ${sharedAction.outputs.length === 1 ? 'output' : 'outputs'}`
                      }
                      onCopy={copySharedAction}
                      onEdit={() => sharedAction && setEditingShared({ kind: 'action', item: sharedAction })}
                      onStop={() => setSharedAction(null)}
                      narrowEnd={toggle}
                    />
                  )}
                </WithSidePanel>
              )}
              {actionId === null && <OutputList form={form} outputs={outputs} />}
            </section>
          </form>
        </>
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

function countAutomationsUsing(automations: NormalisedAutomation, { kind, item }: SharedItem): number {
  return Object.values(automations).filter(({ filter, action }) =>
    kind === 'filter'
      ? filter.type === 'shared' && filter.filterId === item?.id
      : action.type === 'shared' && action.actionId === item?.id,
  ).length;
}

function describeConditions(count: number, rule: FilterRule): string {
  if (count === 0) return 'No conditions, every event passes';
  if (count === 1) return '1 condition';
  return `${count} conditions, match ${rule}`;
}

interface SharedSourceProps {
  kind: 'filter' | 'action';
  /** undefined when the shared item is gone */
  title?: string;
  summary?: string;
  onCopy: () => void;
  onEdit: () => void;
  onStop: () => void;
  /** shown only on narrow layouts, after the row's own buttons */
  narrowEnd?: ReactNode;
}

/** Stands in for the section's own rows while the automation uses a shared filter or action */
function SharedSource({ kind, title, summary, onCopy, onEdit, onStop, narrowEnd }: SharedSourceProps) {
  if (title === undefined) {
    return (
      <SharedSourceRow>
        <Panel.Error>The shared {kind} this automation used no longer exists.</Panel.Error>
        <Button variant='ghosted' className={style.rowEnd} onClick={onStop}>
          Use its own {kind}
        </Button>
      </SharedSourceRow>
    );
  }
  return (
    <SharedSourceRow>
      <span>
        <strong>{title}</strong>
        <span className={style.sharedSummary}> {summary}</span>
      </span>
      <span className={style.rowEnd}>
        <Button variant='ghosted' onClick={onEdit}>
          Edit {kind}
        </Button>
        <Button variant='ghosted' onClick={onCopy}>
          Copy into this automation
        </Button>
        {narrowEnd}
      </span>
    </SharedSourceRow>
  );
}

function SharedSourceRow({ children }: PropsWithChildren) {
  return <div className={style.sharedRow}>{children}</div>;
}

interface SaveAsSharedProps {
  kind: 'filter' | 'action';
  defaultTitle: string;
  onSave: (title: string) => Promise<void>;
}

/** Saves the section's own rows as a new shared filter or action, which the automation then uses */
function SaveAsShared({ kind, defaultTitle, onSave }: SaveAsSharedProps) {
  const [title, setTitle] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string>();

  if (title === null) {
    return (
      <Button variant='subtle' onClick={() => setTitle(defaultTitle)}>
        Save as shared {kind}
      </Button>
    );
  }

  const handleSave = async () => {
    const trimmed = title.trim();
    if (trimmed === '') {
      setError('Give it a title');
      return;
    }
    setIsSaving(true);
    setError(undefined);
    try {
      await onSave(trimmed);
      setTitle(null);
    } catch (saveError) {
      setError(maybeAxiosError(saveError));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className={style.saveShared}>
      <Input
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        onKeyDown={(event) => {
          // the input sits inside the automation form, enter would save the automation instead
          if (event.key !== 'Enter') return;
          event.preventDefault();
          handleSave();
        }}
        placeholder={`Shared ${kind} title`}
        aria-label={`Shared ${kind} title`}
        autoFocus
      />
      <Button variant='primary' onClick={handleSave} loading={isSaving}>
        Save
      </Button>
      <Button variant='ghosted' disabled={isSaving} onClick={() => setTitle(null)}>
        Cancel
      </Button>
      {error && <Panel.Error className={style.fullRow}>{error}</Panel.Error>}
    </div>
  );
}
