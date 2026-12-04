import { AutomationSettings, SharedItemUsage } from 'ontime-types';
import { type ReactNode, type Ref, useState } from 'react';
import { IoAdd, IoPencil, IoTrash } from 'react-icons/io5';

import {
  deleteAction,
  deleteFilter,
  getActionUsage,
  getFilterUsage,
  inlineAction,
  inlineFilter,
} from '../../../../common/api/automation';
import { maybeAxiosError } from '../../../../common/api/utils';
import Button from '../../../../common/components/buttons/Button';
import IconButton from '../../../../common/components/buttons/IconButton';
import Dialog from '../../../../common/components/dialog/Dialog';
import Tag from '../../../../common/components/tag/Tag';
import useAutomationSettings from '../../../../common/hooks-query/useAutomationSettings';
import { summariseOutputs } from '../../../../common/utils/automationOutputs';
import * as Panel from '../../panel-utils/PanelUtils';
import SharedItemForm, { type SharedItem } from './SharedItemForm';

import style from './AutomationsList.module.scss';

type SharedRow = {
  id: string;
  title: string;
  shared: SharedItem;
  summary: ReactNode;
  usedBy: number;
};

interface SharedLibraryListProps {
  settings: AutomationSettings;
  isLoading: boolean;
  filtersRef?: Ref<HTMLDivElement>;
  actionsRef?: Ref<HTMLDivElement>;
}

export default function SharedLibraryList({ settings, isLoading, filtersRef, actionsRef }: SharedLibraryListProps) {
  const automations = Object.values(settings.automations);

  const filterRows = Object.values(settings.filters).map((item) => {
    const { id, title, rule, conditions } = item;
    return {
      id,
      title,
      shared: { kind: 'filter' as const, item },
      summary: (
        <Tag>
          {conditions.length === 0
            ? 'Every event'
            : conditions.length === 1
              ? '1 condition'
              : `${conditions.length} conditions, ${rule}`}
        </Tag>
      ),
      usedBy: automations.filter(({ filter }) => filter.type === 'shared' && filter.filterId === id).length,
    };
  });

  const actionRows = Object.values(settings.actions).map((item) => {
    const { id, title, outputs } = item;
    return {
      id,
      title,
      shared: { kind: 'action' as const, item },
      summary:
        outputs.length === 0 ? (
          <Tag variant='warning'>No outputs</Tag>
        ) : (
          summariseOutputs(outputs).map(({ type, label, count }) => (
            <Tag key={type}>{count > 1 ? `${label} ×${count}` : label}</Tag>
          ))
        ),
      usedBy: automations.filter(({ action }) => action.type === 'shared' && action.actionId === id).length,
    };
  });

  return (
    <>
      <div ref={filtersRef}>
        <SharedTable kind='filter' rows={filterRows} isLoading={isLoading} />
      </div>
      <div ref={actionsRef}>
        <SharedTable kind='action' rows={actionRows} isLoading={isLoading} />
      </div>
    </>
  );
}

interface SharedTableProps {
  kind: 'filter' | 'action';
  rows: SharedRow[];
  isLoading: boolean;
}

const sharedApi = {
  filter: { getUsage: getFilterUsage, inline: inlineFilter, remove: deleteFilter },
  action: { getUsage: getActionUsage, inline: inlineAction, remove: deleteAction },
};

function SharedTable({ kind, rows, isLoading }: SharedTableProps) {
  const { refetch } = useAutomationSettings();
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Pick<SharedRow, 'shared' | 'usedBy'> | null>(null);
  const create = () => setEditing({ shared: { kind }, usedBy: 0 });

  /** the item being deleted, with the automations that still use it */
  const [deleting, setDeleting] = useState<{ id: string; title: string; usage: SharedItemUsage } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const api = sharedApi[kind];

  const askDelete = async (id: string, title: string) => {
    setDeleteError(null);
    try {
      setDeleting({ id, title, usage: await api.getUsage(id) });
    } catch (error) {
      setDeleteError(maybeAxiosError(error));
    }
  };

  const handleDelete = async ({ id, usage }: { id: string; usage: SharedItemUsage }) => {
    setIsDeleting(true);
    try {
      if (usage.length > 0) await api.inline(id);
      await api.remove(id);
    } catch (error) {
      setDeleteError(maybeAxiosError(error));
    } finally {
      setIsDeleting(false);
      setDeleting(null);
      refetch();
    }
  };

  return (
    <Panel.Section>
      <Panel.Card>
        {editing && <SharedItemForm shared={editing.shared} usedBy={editing.usedBy} onClose={() => setEditing(null)} />}
        <Panel.SubHeader>
          {kind === 'filter' ? 'Filters' : 'Actions'}
          <Button onClick={create}>
            New <IoAdd />
          </Button>
        </Panel.SubHeader>
        <Panel.Divider />
        <Panel.Section>
          <Panel.Table className={style.table}>
            <thead>
              <tr>
                <th style={{ width: '40%' }}>Title</th>
                <th style={{ width: '30%' }}>{kind === 'filter' ? 'Filter' : 'Sends'}</th>
                <th style={{ width: '20%' }}>Used by</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {!isLoading && rows.length === 0 && (
                <Panel.TableEmpty
                  title={`No shared ${kind}s yet`}
                  description={`Create one here, or save one from the ${kind === 'filter' ? 'Filter' : 'Action'} section of an automation.`}
                  action={
                    <Button variant='primary' onClick={create}>
                      Create {kind}
                    </Button>
                  }
                />
              )}
              {rows.map((row) => {
                const { id, title, summary, usedBy } = row;
                return (
                  <tr key={id}>
                    <td>{title}</td>
                    <td>
                      <div className={style.tags}>{summary}</div>
                    </td>
                    <td>{usedBy === 1 ? '1 automation' : `${usedBy} automations`}</td>
                    <Panel.InlineElements align='end' relation='inner' as='td'>
                      <IconButton
                        variant='ghosted-white'
                        aria-label={`Edit shared ${kind}`}
                        onClick={() => setEditing(row)}
                      >
                        <IoPencil />
                      </IconButton>
                      <IconButton
                        variant='ghosted-destructive'
                        aria-label={`Delete shared ${kind}`}
                        onClick={() => askDelete(id, title)}
                      >
                        <IoTrash />
                      </IconButton>
                    </Panel.InlineElements>
                  </tr>
                );
              })}
              {deleteError && (
                <tr>
                  <td colSpan={4}>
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
        title={`Delete shared ${kind}`}
        showBackdrop
        showCloseButton
        bodyElements={
          deleting && (
            <>
              <p>
                You will permanently remove the {kind} <strong>{deleting.title}</strong>. This cannot be undone.
              </p>
              {deleting.usage.length > 0 && (
                <>
                  <p>
                    This {kind} is used by {deleting.usage.length === 1 ? 'automation' : 'automations'}:
                  </p>
                  <ul>
                    {deleting.usage.map(({ automationId, title }) => (
                      <li key={automationId}>{title}</li>
                    ))}
                  </ul>
                </>
              )}
            </>
          )
        }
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
              {deleting?.usage.length ? `Copy into automations and delete` : `Delete ${kind}`}
            </Button>
          </>
        }
      />
    </Panel.Section>
  );
}
