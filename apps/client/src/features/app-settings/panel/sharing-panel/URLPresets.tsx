import { OntimeView, URLPreset } from 'ontime-types';
import { useState } from 'react';
import { IoAdd, IoOpenOutline, IoPencil, IoTrash } from 'react-icons/io5';

import { maybeAxiosError } from '../../../../common/api/utils';
import Button from '../../../../common/components/buttons/Button';
import IconButton from '../../../../common/components/buttons/IconButton';
import ConfirmDialog from '../../../../common/components/confirm-dialog/ConfirmDialog';
import Help from '../../../../common/components/help/Help';
import Switch from '../../../../common/components/switch/Switch';
import Tag from '../../../../common/components/tag/Tag';
import useUrlPresets, { useUpdateUrlPreset } from '../../../../common/hooks-query/useUrlPresets';
import { handleLinks } from '../../../../common/utils/linkUtils';
import * as Panel from '../../panel-utils/PanelUtils';
import URLPresetForm from './composite/URLPresetForm';

type FormState = {
  isOpen: boolean;
  preset?: URLPreset;
};

const urlPresetsDocs = 'https://docs.getontime.no/features/url-presets/';

export default function URLPresets() {
  const [formState, setFormState] = useState<FormState>({ isOpen: false, preset: undefined });
  const [actionError, setActionError] = useState<string | null>(null);
  const [deleteAlias, setDeleteAlias] = useState<string | null>(null);
  const { data, status } = useUrlPresets();
  const { updatePreset, deletePreset, isMutating } = useUpdateUrlPreset();

  const openNewForm = () => setFormState({ isOpen: true });
  const openEditForm = (preset: URLPreset) => setFormState({ isOpen: true, preset });
  const closeForm = () => setFormState({ isOpen: false, preset: undefined });

  const persistPreset = async (preset: URLPreset) => {
    setActionError(null);
    try {
      await updatePreset(preset.alias, preset);
    } catch (error) {
      setActionError(maybeAxiosError(error));
    }
  };

  const handleDelete = async (alias: string) => {
    setActionError(null);
    try {
      await deletePreset(alias);
    } catch (error) {
      setActionError(maybeAxiosError(error));
    } finally {
      setDeleteAlias(null);
    }
  };

  return (
    <Panel.Section>
      <Panel.Card>
        {formState.isOpen && <URLPresetForm urlPreset={formState.preset} onClose={closeForm} />}
        <Panel.SubHeader>
          URL presets
          <Button variant='subtle-white' onClick={openNewForm}>
            New <IoAdd />
          </Button>
        </Panel.SubHeader>
        <Help docsUrl={urlPresetsDocs}>
          A short alias for an Ontime URL, with its parameters. Paste a URL from your browser to start.
        </Help>
        <Panel.Section>
          <Panel.Loader isLoading={status === 'pending'} />
          <Panel.Error>{actionError}</Panel.Error>
          <Panel.Table>
            <thead>
              <tr>
                <th>Enabled</th>
                <th>Show in nav</th>
                <th>Target view</th>
                <th>Alias</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {data.length === 0 && (
                <Panel.TableEmpty
                  title='No URL presets yet'
                  description='A preset gives one of your views a short, memorable address, with all of its options baked in.'
                  action={
                    <Button variant='primary' onClick={openNewForm}>
                      Create preset <IoAdd />
                    </Button>
                  }
                />
              )}
              {data.map((preset, index) => {
                const isCuesheet = preset.target === OntimeView.Cuesheet;
                return (
                  <tr key={preset.alias}>
                    <td>
                      <Switch
                        checked={preset.enabled}
                        onCheckedChange={(enabled) => persistPreset({ ...preset, enabled })}
                        disabled={isMutating}
                        aria-label='Toggle preset enabled'
                      />
                    </td>
                    <td>
                      <Switch
                        checked={preset.displayInNav}
                        onCheckedChange={(checked) => persistPreset({ ...preset, displayInNav: checked })}
                        disabled={isMutating || isCuesheet}
                      />
                    </td>
                    <td>
                      <Tag>{preset.target}</Tag>
                    </td>
                    <td style={{ width: '100%' }}>{preset.alias}</td>
                    <Panel.RowActions>
                      <IconButton
                        variant='ghosted-white'
                        aria-label={`Open ${preset.alias}`}
                        onClick={(event) => handleLinks(preset.alias, event)}
                        disabled={isMutating}
                      >
                        <IoOpenOutline />
                      </IconButton>
                      <IconButton
                        onClick={() => openEditForm(preset)}
                        variant='ghosted-white'
                        aria-label={`Edit ${preset.alias}`}
                        data-testid={`field__edit_${index}`}
                        disabled={isMutating}
                      >
                        <IoPencil />
                      </IconButton>
                      <IconButton
                        onClick={() => setDeleteAlias(preset.alias)}
                        variant='ghosted-destructive'
                        aria-label={`Delete ${preset.alias}`}
                        data-testid={`field__delete_${index}`}
                        disabled={isMutating}
                      >
                        <IoTrash />
                      </IconButton>
                    </Panel.RowActions>
                  </tr>
                );
              })}
            </tbody>
          </Panel.Table>
        </Panel.Section>
      </Panel.Card>
      {deleteAlias !== null && (
        <ConfirmDialog
          isOpen
          onClose={() => setDeleteAlias(null)}
          title='Delete URL preset'
          confirmLabel='Delete URL preset'
          loading={isMutating}
          onConfirm={() => handleDelete(deleteAlias)}
        >
          Delete <strong>{deleteAlias}</strong>? Links that use it will stop working.
        </ConfirmDialog>
      )}
    </Panel.Section>
  );
}
