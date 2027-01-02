import { Automation, AutomationDTO, AutomationSettings, AutomationUsage, Filter } from 'ontime-types';
import { Fragment, type ReactElement, useRef, useState } from 'react';
import { IoAdd, IoPencil, IoTrash } from 'react-icons/io5';

import { deleteAutomation, getAutomationUsage } from '../../../../common/api/automation';
import { maybeAxiosError } from '../../../../common/api/utils';
import Button from '../../../../common/components/buttons/Button';
import IconButton from '../../../../common/components/buttons/IconButton';
import Dialog from '../../../../common/components/dialog/Dialog';
import { DropdownMenu } from '../../../../common/components/dropdown-menu/DropdownMenu';
import Info from '../../../../common/components/info/Info';
import Tag from '../../../../common/components/tag/Tag';
import { lifecycleLabels } from '../../../../common/constants/timerLifecycle';
import useAutomationSettings from '../../../../common/hooks-query/useAutomationSettings';
import useAutomationUsage from '../../../../common/hooks-query/useAutomationUsage';
import { useOnLoadedProjectChange } from '../../../../common/hooks-query/useProjectList';
import { useProjectRundowns } from '../../../../common/hooks-query/useProjectRundowns';
import { summariseOutputs } from '../../../../common/utils/automationOutputs';
import * as Panel from '../../panel-utils/PanelUtils';
import AutomationForm from './AutomationForm';
import AutomationUsageList from './AutomationUsageList';
import { countEventUsage } from './automationUtils';
import RecipeEditor from './RecipeEditor';

import style from './AutomationsList.module.scss';

const automationPlaceholder: AutomationDTO = {
  title: '',
  triggers: [],
  filter: { rule: 'all', conditions: [] },
  outputs: [],
};

interface AutomationsListProps {
  settings: AutomationSettings;
  enabledAutomations: boolean;
  isLoading: boolean;
}

export default function AutomationsList({ settings, enabledAutomations, isLoading }: AutomationsListProps) {
  const { automations } = settings;
  const { refetch } = useAutomationSettings();
  const usage = useAutomationUsage();
  const { data: projectRundowns } = useProjectRundowns();
  const [automationFormData, setAutomationFormData] = useState<Automation | AutomationDTO | null>(null);
  const [isPickingRecipe, setIsPickingRecipe] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  /** the automation being deleted, with the events of every rundown that still use it */
  const [deleting, setDeleting] = useState<{ id: string; title: string; usage: AutomationUsage } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  /** the delete which was asked last, an answer to any other comes too late */
  const askedDelete = useRef(0);
  // the question is about the project it was asked in
  useOnLoadedProjectChange(() => {
    askedDelete.current += 1;
    setDeleting(null);
  });

  const askDelete = async (id: string, title: string) => {
    askedDelete.current += 1;
    const asked = askedDelete.current;
    setDeleteError(null);
    try {
      const usage = await getAutomationUsage(id);
      if (asked === askedDelete.current) setDeleting({ id, title, usage });
    } catch (error) {
      if (asked === askedDelete.current) setDeleteError(maybeAxiosError(error));
    }
  };

  const handleDelete = async ({ id, usage }: { id: string; usage: AutomationUsage }) => {
    setIsDeleting(true);
    try {
      // events which started using it since the dialog opened are not in the usage shown, the server then refuses
      await deleteAutomation(id, usage.length > 0);
    } catch (error) {
      setDeleteError(maybeAxiosError(error));
    } finally {
      setIsDeleting(false);
      setDeleting(null);
      refetch();
    }
  };

  const arrayAutomations = Object.keys(automations);

  const newAutomationMenu = (trigger: ReactElement, label = 'New') => (
    <DropdownMenu
      render={trigger}
      items={[
        { type: 'item', label: 'Blank', onClick: () => setAutomationFormData(automationPlaceholder) },
        { type: 'item', label: 'From a recipe', onClick: () => setIsPickingRecipe(true) },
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
        {isPickingRecipe && <RecipeEditor onClose={() => setIsPickingRecipe(false)} />}
        <Panel.SubHeader>
          Automations
          {newAutomationMenu(<Button variant='subtle-white' />)}
        </Panel.SubHeader>
        <Panel.Section>
          {!enabledAutomations && arrayAutomations.length > 0 && (
            <Info type='warning'>
              Automations are disabled. You can still manage them, but they won&apos;t run until enabled.
            </Info>
          )}

          <Panel.Table>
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
                const { loaded, unloaded } = countEventUsage(usage?.[automationId] ?? [], projectRundowns.loaded);
                return (
                  <Fragment key={automationId}>
                    <tr>
                      <td>{automation.title}</td>
                      <td>
                        <div className={style.tags}>
                          {automation.triggers.map((cycle) => (
                            <Tag key={cycle}>{lifecycleLabels[cycle]}</Tag>
                          ))}
                          {loaded > 0 && <Tag>{`From ${countEvents(loaded)}`}</Tag>}
                          {unloaded > 0 && <Tag>{`From ${countEvents(unloaded)} in unloaded rundowns`}</Tag>}
                          {usage && automation.triggers.length === 0 && loaded + unloaded === 0 && (
                            <Tag variant='warning'>Never runs</Tag>
                          )}
                        </div>
                      </td>
                      <td>
                        <FilterSummary filter={automation.filter} />
                      </td>
                      <td>
                        {automation.outputs.length === 0 ? (
                          <Tag variant='warning'>No outputs</Tag>
                        ) : (
                          summariseOutputs(automation.outputs).map(({ type, label, count }) => (
                            <Tag key={type}>{count > 1 ? `${label} ×${count}` : label}</Tag>
                          ))
                        )}
                      </td>
                      <Panel.RowActions>
                        <IconButton
                          variant='ghosted-white'
                          aria-label={`Edit ${automation.title}`}
                          onClick={() => setAutomationFormData(automation)}
                        >
                          <IoPencil />
                        </IconButton>
                        <IconButton
                          variant='ghosted-destructive'
                          aria-label={`Delete ${automation.title}`}
                          onClick={() => askDelete(automationId, automation.title)}
                        >
                          <IoTrash />
                        </IconButton>
                      </Panel.RowActions>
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
            <Button variant='subtle-white' size='large' onClick={() => setDeleting(null)}>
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
      {usage.length > 0 && <AutomationUsageList usage={usage} />}
    </>
  );
}

function countEvents(count: number): string {
  return count === 1 ? '1 event' : `${count} events`;
}

function FilterSummary({ filter }: { filter: Filter }) {
  const count = filter.conditions.length;
  if (count === 0) return <Tag>Every event</Tag>;
  return <Tag>{count === 1 ? '1 condition' : `${count} conditions, ${filter.rule}`}</Tag>;
}
