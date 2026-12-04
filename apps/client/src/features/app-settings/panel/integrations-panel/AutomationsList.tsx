import { Automation, AutomationDTO, AutomationSettings, AutomationUsage } from 'ontime-types';
import { Fragment, type ReactElement, useMemo, useState } from 'react';
import { IoAdd, IoPencil, IoTrash } from 'react-icons/io5';

import { deleteAutomation, getAutomationUsage, removeAutomationFromAllEvents } from '../../../../common/api/automation';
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
  /** the automation being deleted, with the events of every rundown that still use it */
  const [deleting, setDeleting] = useState<{ id: string; title: string; usage: AutomationUsage } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const askDelete = async (id: string, title: string) => {
    setDeleteError(null);
    try {
      setDeleting({ id, title, usage: await getAutomationUsage(id) });
    } catch (error) {
      setDeleteError(maybeAxiosError(error));
    }
  };

  const handleDelete = async ({ id, usage }: { id: string; usage: AutomationUsage }) => {
    setIsDeleting(true);
    try {
      if (usage.length > 0) await removeAutomationFromAllEvents(id);
      await deleteAutomation(id);
    } catch (error) {
      setDeleteError(maybeAxiosError(error));
    } finally {
      setIsDeleting(false);
      setDeleting(null);
      refetch();
    }
  };

  const eventCounts = useMemo(
    () => Object.fromEntries(Object.keys(automations).map((id) => [id, findEventsUsingAutomation(rundown, id).length])),
    [automations, rundown],
  );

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
                          onClick={() => askDelete(automationId, automation.title)}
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
        isOpen={deleting !== null}
        onClose={() => setDeleting(null)}
        title='Delete automation'
        showBackdrop
        showCloseButton
        bodyElements={deleting && <DeleteMessage title={deleting.title} usage={deleting.usage} />}
        footerElements={
          <>
            <Button size='large' onClick={() => setDeleting(null)}>
              Cancel
            </Button>
            <Button
              variant='destructive'
              size='large'
              loading={isDeleting}
              onClick={() => deleting && handleDelete(deleting)}
            >
              {deleting?.usage.length ? 'Remove from events and delete' : 'Delete automation'}
            </Button>
          </>
        }
      />
    </Panel.Section>
  );
}

function DeleteMessage({ title, usage }: { title: string; usage: AutomationUsage }) {
  return (
    <>
      <p>
        You will permanently remove the automation <strong>{title}</strong>. This cannot be undone.
      </p>
      {usage.length > 0 && (
        <>
          <p>This automation is used by events in:</p>
          <ul>
            {usage.map(({ rundownId, title, eventCount }) => (
              <li key={rundownId}>
                {title}: {eventCount === 1 ? '1 event' : `${eventCount} events`}
              </li>
            ))}
          </ul>
        </>
      )}
    </>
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
