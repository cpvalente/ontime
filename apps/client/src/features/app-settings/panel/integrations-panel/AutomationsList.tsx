import { Automation, AutomationDTO, AutomationSettings } from 'ontime-types';
import { Fragment, type ReactElement, useMemo, useState } from 'react';
import { IoAdd, IoPencil, IoTrash } from 'react-icons/io5';

import { deleteAutomation } from '../../../../common/api/automation';
import { maybeAxiosError } from '../../../../common/api/utils';
import Button from '../../../../common/components/buttons/Button';
import IconButton from '../../../../common/components/buttons/IconButton';
import Dialog from '../../../../common/components/dialog/Dialog';
import { DropdownMenu } from '../../../../common/components/dropdown-menu/DropdownMenu';
import Info from '../../../../common/components/info/Info';
import Tag from '../../../../common/components/tag/Tag';
import { lifecycleLabels } from '../../../../common/constants/timerLifecycle';
import useAutomationSettings from '../../../../common/hooks-query/useAutomationSettings';
import { useLoadedRundown } from '../../../../common/hooks-query/useLoadedRundown';
import { getAutomationOutputs, summariseOutputs } from '../../../../common/utils/automationOutputs';
import * as Panel from '../../panel-utils/PanelUtils';
import AutomationForm from './AutomationForm';
import { type AutomationRecipe, findRecipe } from './automationRecipes';
import { findEventsUsingAutomation } from './automationUtils';
import RecipeEditor from './RecipeEditor';

import style from './AutomationsList.module.scss';

const automationPlaceholder: AutomationDTO = {
  title: '',
  triggers: [],
  filter: { type: 'local', filter: { rule: 'all', conditions: [] } },
  action: { type: 'local', outputs: [] },
};

interface AutomationsListProps {
  settings: AutomationSettings;
  enabledAutomations?: boolean;
  isLoading: boolean;
}

export default function AutomationsList({ settings, enabledAutomations, isLoading }: AutomationsListProps) {
  const { automations, filters, actions } = settings;
  const { refetch } = useAutomationSettings();
  const { data: rundown } = useLoadedRundown();
  const [automationFormData, setAutomationFormData] = useState<Automation | AutomationDTO | null>(null);
  const [recipeEditor, setRecipeEditor] = useState<{
    editing?: { automation: Automation; recipe: AutomationRecipe };
  } | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const handleDelete = async (id: string) => {
    try {
      setDeleteError(null);
      await deleteAutomation(id);
    } catch (error) {
      setDeleteError(maybeAxiosError(error));
    } finally {
      setDeleteId(null);
      refetch();
    }
  };

  const eventCounts = useMemo(
    () => Object.fromEntries(Object.keys(automations).map((id) => [id, findEventsUsingAutomation(rundown, id).length])),
    [automations, rundown],
  );
  const usedByCount = deleteId === null ? 0 : (eventCounts[deleteId] ?? 0);

  const arrayAutomations = Object.keys(automations);

  const newAutomationMenu = (trigger: ReactElement, label = 'New') => (
    <DropdownMenu
      render={trigger}
      items={[
        { type: 'item', label: 'Blank', onClick: () => setAutomationFormData(automationPlaceholder) },
        { type: 'item', label: 'From a recipe', onClick: () => setRecipeEditor({}) },
      ]}
    >
      {label} <IoAdd />
    </DropdownMenu>
  );

  return (
    <Panel.Section>
      <Panel.Card>
        {automationFormData !== null && (
          <AutomationForm automation={automationFormData} onClose={() => setAutomationFormData(null)} />
        )}
        {recipeEditor !== null && (
          <RecipeEditor
            editing={recipeEditor.editing}
            onConvert={(automation) => {
              setRecipeEditor(null);
              setAutomationFormData(automation);
            }}
            onClose={() => setRecipeEditor(null)}
          />
        )}
        <Panel.SubHeader>
          Automations
          {newAutomationMenu(<Button />)}
        </Panel.SubHeader>

        <Panel.Divider />

        <Panel.Section>
          {enabledAutomations === false && (
            <Info type='warning'>
              Automations are disabled. You can still manage them, but they won&apos;t run until enabled.
            </Info>
          )}

          <Panel.Table className={style.table}>
            <thead>
              <tr>
                <th style={{ width: '30%' }}>Title</th>
                <th style={{ width: '30%' }}>Triggers</th>
                <th style={{ width: '15%' }}>Filter</th>
                <th style={{ width: '15%' }}>Sends</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {!isLoading && arrayAutomations.length === 0 && (
                <Panel.TableEmpty
                  title='No automations yet'
                  description='Create one with its triggers, or start it from events in the rundown.'
                  action={newAutomationMenu(<Button variant='primary' />, 'Create automation')}
                />
              )}
              {arrayAutomations.map((automationId) => {
                if (!Object.hasOwn(automations, automationId)) {
                  return null;
                }
                const automation = automations[automationId];
                // an unknown recipe, eg: removed in a later version, is edited as a regular automation
                const recipe = automation.recipe && findRecipe(automation.recipe.id);
                const outputs = getAutomationOutputs(automation, actions);
                const eventCount = eventCounts[automationId] ?? 0;
                return (
                  <Fragment key={automationId}>
                    <tr>
                      <td>
                        {automation.title}{' '}
                        {recipe &&
                          (recipe.deprecated ? <Tag variant='warning'>Deprecated recipe</Tag> : <Tag>Recipe</Tag>)}
                      </td>
                      <td>
                        <div className={style.tags}>
                          {automation.triggers.map(({ cycle }) => (
                            <Tag key={cycle}>{lifecycleLabels[cycle]}</Tag>
                          ))}
                          {eventCount > 0 && <Tag>{`From ${eventCount} ${eventCount === 1 ? 'event' : 'events'}`}</Tag>}
                          {automation.triggers.length === 0 && eventCount === 0 && (
                            <Tag variant='warning'>Never runs</Tag>
                          )}
                        </div>
                      </td>
                      <td>
                        <FilterSummary automation={automation} filters={filters} />
                      </td>
                      <td>
                        {outputs === undefined ? (
                          <Tag variant='warning'>Missing shared action</Tag>
                        ) : outputs.length === 0 ? (
                          <Tag variant='warning'>No outputs</Tag>
                        ) : (
                          summariseOutputs(outputs).map(({ type, label, count }) => (
                            <Tag key={type}>{count > 1 ? `${label} ×${count}` : label}</Tag>
                          ))
                        )}
                      </td>
                      <Panel.InlineElements align='end' relation='inner' as='td'>
                        <IconButton
                          variant='ghosted-white'
                          aria-label='Edit entry'
                          onClick={() =>
                            recipe
                              ? setRecipeEditor({ editing: { automation, recipe } })
                              : setAutomationFormData(automation)
                          }
                        >
                          <IoPencil />
                        </IconButton>
                        <IconButton
                          variant='ghosted-destructive'
                          aria-label='Delete entry'
                          onClick={() => setDeleteId(automationId)}
                        >
                          <IoTrash />
                        </IconButton>
                      </Panel.InlineElements>
                    </tr>
                  </Fragment>
                );
              })}
              {deleteError && (
                <tr>
                  <td colSpan={5}>
                    <Panel.Error>{deleteError}</Panel.Error>
                  </td>
                </tr>
              )}
            </tbody>
          </Panel.Table>
        </Panel.Section>
      </Panel.Card>
      <Dialog
        isOpen={deleteId !== null}
        onClose={() => setDeleteId(null)}
        title='Delete automation'
        showBackdrop
        showCloseButton
        bodyElements={
          usedByCount > 0
            ? `This automation is used by ${usedByCount} ${usedByCount === 1 ? 'event' : 'events'} in this rundown. Remove it from them before deleting it.`
            : 'You will permanently remove this automation. Are you sure? Only the loaded rundown is shown here: if an event in another rundown uses it, Ontime will refuse the delete.'
        }
        footerElements={
          <>
            <Button size='large' onClick={() => setDeleteId(null)}>
              Cancel
            </Button>
            <Button
              variant='destructive'
              size='large'
              disabled={usedByCount > 0}
              onClick={() => deleteId && handleDelete(deleteId)}
            >
              Delete automation
            </Button>
          </>
        }
      />
    </Panel.Section>
  );
}

function FilterSummary({ automation, filters }: { automation: Automation; filters: AutomationSettings['filters'] }) {
  const { filter } = automation;
  if (filter.type === 'shared') {
    const shared = filters[filter.filterId];
    return shared ? <Tag>{shared.title}</Tag> : <Tag variant='warning'>Missing shared filter</Tag>;
  }
  const count = filter.filter.conditions.length;
  if (count === 0) return <Tag>Every event</Tag>;
  return <Tag>{count === 1 ? '1 condition' : `${count} conditions, ${filter.filter.rule}`}</Tag>;
}
