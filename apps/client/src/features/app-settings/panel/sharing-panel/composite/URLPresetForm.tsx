import { OntimeView, URLPreset } from 'ontime-types';
import { regex } from 'ontime-utils';
import { useRef, useState } from 'react';
import { useForm } from 'react-hook-form';

import { maybeAxiosError, unwrapError } from '../../../../../common/api/utils';
import Button from '../../../../../common/components/buttons/Button';
import Input from '../../../../../common/components/input/input/Input';
import Textarea from '../../../../../common/components/input/textarea/Textarea';
import Modal from '../../../../../common/components/modal/Modal';
import Select, { SelectOption } from '../../../../../common/components/select/Select';
import Switch from '../../../../../common/components/switch/Switch';
import useCustomViews from '../../../../../common/hooks-query/useCustomViews';
import { useUpdateUrlPreset } from '../../../../../common/hooks-query/useUrlPresets';
import { generateUrlPresetOptions } from '../../../../../common/utils/urlPresets';
import { viewLabels } from '../../../../../viewerConfig';
import CuesheetLinkOptions, { CuesheetPermissionValues } from '../../../../sharing/composite/CuesheetLinkOptions';
import * as Panel from '../../../panel-utils/PanelUtils';

import style from './URLPresetForm.module.scss';

const viewOptions: SelectOption<URLPreset['target']>[] = [
  { value: OntimeView.Cuesheet, label: viewLabels[OntimeView.Cuesheet] },
  { value: OntimeView.Operator, label: viewLabels[OntimeView.Operator] },
  { value: OntimeView.Timer, label: viewLabels[OntimeView.Timer] },
  { value: OntimeView.Backstage, label: viewLabels[OntimeView.Backstage] },
  { value: OntimeView.Timeline, label: viewLabels[OntimeView.Timeline] },
  { value: OntimeView.StudioClock, label: viewLabels[OntimeView.StudioClock] },
  { value: OntimeView.Countdown, label: viewLabels[OntimeView.Countdown] },
  { value: OntimeView.Teleprompter, label: viewLabels[OntimeView.Teleprompter] },
  { value: OntimeView.ProjectInfo, label: viewLabels[OntimeView.ProjectInfo] },
];

const formId = 'url-preset-form';

const defaultValues: URLPreset = {
  alias: '',
  target: OntimeView.Timer,
  search: '',
  enabled: true,
  displayInNav: false,
};

interface URLPresetFormProps {
  urlPreset?: URLPreset;
  onClose: () => void;
}

export default function URLPresetForm({ urlPreset, onClose }: URLPresetFormProps) {
  const { addPreset, updatePreset, isMutating } = useUpdateUrlPreset();
  const { data: customViews } = useCustomViews();
  const targetOptions: SelectOption<URLPreset['target']>[] = [
    ...viewOptions,
    ...customViews.views.map(({ slug }) => ({ value: `external/${slug}` as const, label: `Custom view: ${slug}` })),
  ];

  const {
    handleSubmit,
    register,
    setError,
    setValue,
    getValues,
    watch,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<URLPreset>({
    defaultValues: urlPreset ?? defaultValues,
    mode: 'onChange',
    resetOptions: {
      keepDirtyValues: true,
    },
  });
  const urlRef = useRef<HTMLInputElement>(null);

  const [urlError, setUrlError] = useState<string | null>(null);

  // Cuesheet read/write permissions live outside react-hook-form
  const initialPermissions: CuesheetPermissionValues = {
    read: urlPreset?.options?.read ?? 'full',
    write: urlPreset?.options?.write ?? 'full',
  };
  const [cuesheetPermissions, setCuesheetPermissions] = useState(initialPermissions);

  const isEditing = urlPreset !== undefined;
  const isEditingCuesheet = urlPreset?.target === OntimeView.Cuesheet;
  const isCuesheet = watch('target') === OntimeView.Cuesheet;
  const permissionsDirty =
    isCuesheet &&
    (cuesheetPermissions.read !== initialPermissions.read || cuesheetPermissions.write !== initialPermissions.write);
  const canSave = isDirty || permissionsDirty;
  const noReadAccess = isCuesheet && cuesheetPermissions.read === '-';

  const setupSubmit = async (data: URLPreset) => {
    try {
      // Preserve / apply cuesheet permissions, which are not part of the form fields
      const payload: URLPreset =
        data.target === OntimeView.Cuesheet
          ? { ...data, target: OntimeView.Cuesheet, options: cuesheetPermissions }
          : data;
      if (urlPreset) {
        await updatePreset(urlPreset.alias, payload);
      } else {
        await addPreset(payload);
      }
      onClose();
    } catch (error) {
      setError('root', { message: maybeAxiosError(error) });
    }
  };

  const selectTarget = (target: URLPreset['target']) => {
    setValue('target', target, { shouldDirty: true, shouldValidate: true });
    // as in the preset table, a cuesheet is not offered in the navigation: drop a choice made for another view
    if (target === OntimeView.Cuesheet) {
      setValue('displayInNav', false, { shouldDirty: true });
    }
  };

  const generateOptions = () => {
    try {
      const preset = generateUrlPresetOptions(getValues('alias'), urlRef.current?.value.trim() ?? '');
      selectTarget(preset.target);
      setValue('search', preset.search, { shouldDirty: true, shouldValidate: true });
      setUrlError(null);
    } catch (error) {
      setUrlError(unwrapError(error));
    }
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      showBackdrop
      showCloseButton
      size='compact'
      title={urlPreset ? 'Edit URL preset' : 'Create URL preset'}
      bodyElements={
        <form id={formId} onSubmit={handleSubmit(setupSubmit)} className={style.column}>
          {!isEditingCuesheet && (
            <div className={style.paste}>
              <label className={style.field}>
                <Panel.InlineElements relation='inner'>
                  <Panel.Description>Paste URL</Panel.Description>
                  <Panel.Error>{urlError}</Panel.Error>
                </Panel.InlineElements>
                <Input
                  ref={urlRef}
                  autoFocus
                  fluid
                  onChange={() => setUrlError(null)}
                  onKeyDown={(event) => {
                    if (event.key !== 'Enter') return;
                    // Enter would otherwise save the preset without the pasted options
                    event.preventDefault();
                    generateOptions();
                  }}
                />
              </label>
              <Button variant='subtle-white' onClick={generateOptions}>
                Generate
              </Button>
            </div>
          )}
          <div className={style.fields}>
            <label className={style.field}>
              <Panel.InlineElements relation='inner'>
                <Panel.Description>Alias</Panel.Description>
                <Panel.Error>{errors.alias?.message}</Panel.Error>
              </Panel.InlineElements>
              <Input
                fluid
                // the alias identifies the preset, the server refuses to change it
                readOnly={isEditing}
                variant={isEditing ? 'ghosted' : 'subtle'}
                {...register('alias', {
                  required: 'Required field',
                  pattern: {
                    value: regex.isUrlSafe,
                    message: 'Use only a-z, 0-9, _ and -',
                  },
                })}
              />
            </label>
            <label className={style.field}>
              <Panel.Description>Target view</Panel.Description>
              <Select
                fluid
                options={targetOptions}
                value={watch('target')}
                disabled={isEditingCuesheet}
                onValueChange={(value: URLPreset['target'] | null) => {
                  if (value === null) return;
                  selectTarget(value);
                }}
              />
            </label>
            <label className={style.field}>
              <Panel.Description>Show in nav</Panel.Description>
              <Switch
                className={style.switch}
                checked={watch('displayInNav')}
                disabled={isCuesheet}
                onCheckedChange={(value: boolean) =>
                  setValue('displayInNav', value, { shouldDirty: true, shouldValidate: true })
                }
              />
            </label>
          </div>
          {!isEditingCuesheet && (
            <label className={style.field}>
              <Panel.Description>Parameters</Panel.Description>
              <Textarea fluid rows={2} {...register('search')} />
            </label>
          )}
          {isCuesheet && (
            <CuesheetLinkOptions
              initialRead={initialPermissions.read}
              initialWrite={initialPermissions.write}
              onChange={setCuesheetPermissions}
            />
          )}
        </form>
      }
      footerElements={
        <>
          <Panel.Error>{errors.root?.message}</Panel.Error>
          <Button variant='subtle-white' onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant='primary'
            type='submit'
            form={formId}
            disabled={!canSave || noReadAccess}
            loading={isSubmitting || isMutating}
          >
            Save
          </Button>
        </>
      }
    />
  );
}
