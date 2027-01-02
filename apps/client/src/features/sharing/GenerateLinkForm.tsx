import { OntimeView, ProjectRundown, URLPreset } from 'ontime-types';
import { generateId, regex } from 'ontime-utils';
import { FormEvent, useCallback, useRef, useState } from 'react';
import { FieldErrors, useForm } from 'react-hook-form';
import { IoCheckmark, IoCopy, IoQrCodeOutline } from 'react-icons/io5';

import { generateUrl } from '../../common/api/session';
import { maybeAxiosError } from '../../common/api/utils';
import Button from '../../common/components/buttons/Button';
import Help from '../../common/components/help/Help';
import Input from '../../common/components/input/input/Input';
import QRCode from '../../common/components/qr-code/QrCode';
import Select from '../../common/components/select/Select';
import Switch from '../../common/components/switch/Switch';
import { useLoadedProjectId } from '../../common/hooks-query/useProjectList';
import { useUpdateUrlPreset } from '../../common/hooks-query/useUrlPresets';
import { useCopiedFlag } from '../../common/hooks/useCopiedFlag';
import { canCopyToClipboard, copyToClipboard, safeCopyPendingToClipboard } from '../../common/utils/copyToClipboard';
import { isLoopbackAddress } from '../../common/utils/linkUtils';
import { cx } from '../../common/utils/styleUtils';
import { getRundownParamValue, rundownParam } from '../../common/utils/urlPresets';
import { capabilities, serverURL } from '../../externals';
import * as Panel from '../app-settings/panel-utils/PanelUtils';
import CuesheetLinkOptions, { CuesheetPermissionValues } from './composite/CuesheetLinkOptions';

import style from './GenerateLinkForm.module.scss';

interface GenerateLinkFormProps {
  hostOptions: { value: string; label: string }[];
  pathOptions: { value: OntimeView | string; label: string }[];
  presets: URLPreset[];
  isLockedToView?: boolean;
  pickedRundown?: ProjectRundown;
}

type GenericLinkOptions = {
  baseUrl: string;
  path: OntimeView | string; // we use empty string for Companion view
  authenticate: boolean;
  lockConfig: boolean;
  lockNav: boolean;
};

type CuesheetLinkOptions = GenericLinkOptions & {
  path: OntimeView.Cuesheet;

  alias: string;
  options: {
    read?: string;
    write?: string;
  };
};

type GenerateLinkFormOptions = GenericLinkOptions | CuesheetLinkOptions;

type GenerateLinkState = 'pending' | 'loading' | 'success' | 'error';

const qrSize = 160;

function isLoopbackBaseUrl(baseUrl: string) {
  try {
    return isLoopbackAddress(new URL(baseUrl).hostname);
  } catch {
    return false;
  }
}

function CopyLinkButton({ url }: { url: string }) {
  const { copied, flagCopied } = useCopiedFlag();
  const clipboardAvailable = canCopyToClipboard();

  const handleCopy = async () => {
    try {
      if (!(await copyToClipboard(url))) return;
      flagCopied();
    } catch {
      // ignore errors
    }
  };

  return (
    <Button variant='subtle-white' fluid disabled={!url || !clipboardAvailable} onClick={handleCopy}>
      {copied ? <IoCheckmark /> : <IoCopy />}
      Copy link
    </Button>
  );
}

export default function GenerateLinkForm({
  hostOptions,
  pathOptions,
  presets,
  isLockedToView,
  pickedRundown,
}: GenerateLinkFormProps) {
  const [formState, setFormState] = useState<GenerateLinkState>('pending');
  const [url, setUrl] = useState('');
  const [cuesheetPermissions, setCuesheetPermissions] = useState<CuesheetPermissionValues>({
    read: 'full',
    write: 'full',
  });
  const generatedAlias = useRef<string>(`cuesheet-${generateId()}`);

  const loadedProjectId = useLoadedProjectId();
  const { addPreset, updatePreset } = useUpdateUrlPreset();
  // Tracks the alias we already created this session so re-generating updates rather than duplicates it
  const createdAlias = useRef<string | null>(null);

  /**
   * Permissions live outside react-hook-form, so we reset a successful state manually
   * whenever they change - this re-arms the "Create share link" button as the previous
   * link no longer reflects the selected permissions.
   */
  const handlePermissionsChange = useCallback((permissions: CuesheetPermissionValues) => {
    setCuesheetPermissions(permissions);
    setFormState((current) => (current === 'success' ? 'pending' : current));
  }, []);

  const {
    handleSubmit,
    setError,
    watch,
    setValue,
    reset,
    register,
    formState: { errors, isDirty },
  } = useForm<GenerateLinkFormOptions>({
    mode: 'onChange',
    defaultValues: {
      baseUrl: serverURL,
      path: isLockedToView ? pathOptions[0].value : OntimeView.Timer,
      authenticate: false,
      lockConfig: false,
      lockNav: false,
    },
  });

  /**
   * If the user is generating a link to the cuesheet we gather extra options
   * The extra options are saved into a URL preset which we then request a share link for
   */
  const createPresetFromOptions = async (
    alias: string,
    options: CuesheetLinkOptions['options'],
  ): Promise<URLPreset | undefined> => {
    if (options.read === '-') {
      throw new Error('Cannot create a share with no read permissions');
    }
    const payload = {
      target: OntimeView.Cuesheet,
      enabled: true,
      alias,
      search: '',
      displayInNav: false,
      options,
    } as const;
    // Re-generating with the same name updates the existing preset instead of failing on a duplicate alias
    const presets = createdAlias.current === alias ? await updatePreset(alias, payload) : await addPreset(payload);
    createdAlias.current = alias;
    return presets.find((preset) => preset.alias === alias);
  };

  const onSubmit = async (options: GenerateLinkFormOptions, onUrl: (url: string) => void) => {
    try {
      setFormState('loading');
      if (options.path === OntimeView.Cuesheet) {
        const urlPreset = await createPresetFromOptions((options as CuesheetLinkOptions).alias, {
          read: cuesheetPermissions.read,
          write: cuesheetPermissions.write,
        });

        if (!urlPreset) {
          throw new Error('Failed to create URL preset for Cuesheet');
        }

        const shareUrl = new URL(
          await generateUrl({
            baseUrl: options.baseUrl,
            path: options.path,
            authenticate: options.authenticate,
            lockConfig: options.lockConfig,
            lockNav: options.lockNav,
            preset: urlPreset.alias,
          }),
        );
        if (pickedRundown) {
          shareUrl.searchParams.set(rundownParam, getRundownParamValue(loadedProjectId, pickedRundown.id));
        }
        onUrl(shareUrl.href);
        setUrl(shareUrl.href);
      } else {
        const presetPath = options.path.startsWith('preset-') ? options.path.replace('preset-', '') : undefined;
        const path = presetPath ? presets.find((preset) => preset.alias === presetPath)?.target : options.path;
        if (!path) {
          throw new Error(`Could not resolve preset: ${path}`);
        }

        const url = await generateUrl({
          baseUrl: options.baseUrl,
          path,
          authenticate: options.authenticate,
          lockConfig: options.lockConfig,
          lockNav: options.lockNav,
          preset: presetPath,
        });

        onUrl(url);
        setUrl(url);
      }
      reset(options, {
        keepValues: true,
        keepDirty: false,
      });
      setFormState('success');
    } catch (error) {
      const message = maybeAxiosError(error);
      setError('root', { message });
      setFormState('error');
    }
  };

  const handleFormSubmit = (event: FormEvent<HTMLFormElement>) => {
    // Safari only allows clipboard writes started synchronously in the user gesture,
    // so we start the copy now and fill it once the link is generated (or cancel it on failure)
    const pendingUrl = new Promise<string>((resolve, reject) => {
      handleSubmit((options) => onSubmit(options, resolve).finally(reject), reject)(event);
    });
    safeCopyPendingToClipboard(pendingUrl);
  };

  const isLoopback = isLoopbackBaseUrl(watch('baseUrl'));
  const noReadAccess = watch('path') === OntimeView.Cuesheet && cuesheetPermissions.read === '-';
  const canSubmit = isDirty || formState !== 'success';
  // the displayed link no longer matches the selected options
  const isStale = Boolean(url) && canSubmit;

  return (
    <form onSubmit={handleFormSubmit} className={style.form}>
      {!isLockedToView && (
        <Help>You can generate a link to share with your team or to use in automation (such as companion).</Help>
      )}
      <div className={style.layout}>
        <div className={style.options}>
          <Panel.ListGroup>
            {isLockedToView ? (
              <input type='hidden' value={watch('path')} />
            ) : (
              <Panel.ListItem>
                <Panel.Field title='Ontime view' description='The view or URL preset the link opens' />
                <Select
                  options={pathOptions}
                  value={watch('path')}
                  onValueChange={(value: OntimeView | string | null) => {
                    if (value === null) return;
                    setValue('path', value, { shouldDirty: true });
                  }}
                />
              </Panel.ListItem>
            )}
            {capabilities.canListNetworkInterfaces ? (
              <Panel.ListItem className={style.host}>
                <Panel.Field
                  title='Host IP'
                  description={
                    isLoopback
                      ? 'Only works on this computer, select a network address'
                      : 'The network address recipients use to reach Ontime'
                  }
                  descriptionTone={isLoopback ? 'warning' : 'default'}
                />
                <Select
                  options={hostOptions}
                  value={watch('baseUrl')}
                  onValueChange={(value: string | null) => {
                    if (value === null) return;
                    setValue('baseUrl', value, { shouldDirty: true });
                  }}
                />
              </Panel.ListItem>
            ) : (
              <input hidden readOnly name='baseUrl' value={serverURL} />
            )}

            {watch('path') === OntimeView.Cuesheet && (
              <>
                <Panel.ListItem>
                  <Panel.Field
                    title='Link name'
                    description='Saved as a URL preset, so you can edit or remove access later'
                    error={(errors as FieldErrors<CuesheetLinkOptions>).alias?.message}
                  />
                  <Input
                    defaultValue={generatedAlias.current}
                    {...register('alias', {
                      setValueAs: (value: string) => value.toLowerCase(),
                      required: 'Alias cannot be empty and must be unique',
                      pattern: {
                        value: regex.isUrlSafe,
                        message: 'Field can only contain URL safe characters (a-z, 0-9, _ and -)',
                      },
                    })}
                  />
                </Panel.ListItem>
                <Panel.ListItem>
                  <Panel.Field
                    title={pickedRundown ? `Opens on "${pickedRundown.title}"` : 'Opens on the loaded rundown'}
                    description='Recipients can pick another rundown'
                  />
                </Panel.ListItem>
              </>
            )}

            <Panel.ListItem>
              <Panel.Field title='Hide menu' description='Hide the navigation menu' />
              <Switch
                size='large'
                name='lockNav'
                data-testid='lockNav'
                checked={watch('lockNav')}
                onCheckedChange={(checked) => setValue('lockNav', checked, { shouldDirty: true })}
                disabled={watch('lockConfig')}
              />
            </Panel.ListItem>
            {watch('path') !== OntimeView.Cuesheet && (
              <Panel.ListItem>
                <Panel.Field title='Hide view settings' description='Hide the view settings and the navigation menu' />
                <Switch
                  size='large'
                  name='lockConfig'
                  data-testid='lockConfig'
                  checked={watch('lockConfig')}
                  onCheckedChange={(checked) => {
                    if (checked) {
                      setValue('lockNav', checked, { shouldDirty: true });
                    }
                    setValue('lockConfig', checked, { shouldDirty: true });
                  }}
                />
              </Panel.ListItem>
            )}
            <Panel.ListItem>
              <Panel.Field
                title='Include login in link'
                description='Include a login token so recipients skip the password prompt'
              />
              <Switch
                size='large'
                name='authenticate'
                data-testid='authenticate'
                checked={watch('authenticate')}
                onCheckedChange={(checked) => setValue('authenticate', checked, { shouldDirty: true })}
              />
            </Panel.ListItem>
          </Panel.ListGroup>
          {watch('path') === OntimeView.Cuesheet && <CuesheetLinkOptions onChange={handlePermissionsChange} />}
        </div>

        <div className={style.result}>
          <div className={style.preview}>
            <div className={cx([style.qr, isStale && style.stale])}>
              {url ? <QRCode size={qrSize} value={url} /> : <IoQrCodeOutline className={style.qrPlaceholder} />}
            </div>
            {isStale && <div className={style.staleNotice}>Options changed. Create a new link to apply them.</div>}
          </div>
          <div className={cx([style.link, isStale && style.stale])}>
            {url ? (
              <span data-testid='copy-link'>{url}</span>
            ) : (
              <span className={style.linkPlaceholder}>Your link will appear here once you create it.</span>
            )}
          </div>
          <CopyLinkButton key={url} url={url} />
          <Button
            type='submit'
            variant={canSubmit ? 'primary' : 'subtle-white'}
            loading={formState === 'loading'}
            disabled={noReadAccess}
            fluid
          >
            {canSubmit ? 'Create share link' : 'Link created'}
          </Button>
          {errors.root?.message && <Panel.Error>{errors.root.message}</Panel.Error>}
        </div>
      </div>
    </form>
  );
}
