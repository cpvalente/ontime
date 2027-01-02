import { type ProjectData } from 'ontime-types';
import { ChangeEvent, useEffect, useMemo, useRef, useState } from 'react';
import { useFieldArray } from 'react-hook-form';
import { IoAdd, IoDownloadOutline, IoTrash } from 'react-icons/io5';

import { projectLogoPath } from '../../../../common/api/constants';
import { uploadProjectLogo } from '../../../../common/api/projectData';
import { maybeAxiosError } from '../../../../common/api/utils';
import Button from '../../../../common/components/buttons/Button';
import Input from '../../../../common/components/input/input/Input';
import Textarea from '../../../../common/components/input/textarea/Textarea';
import useProjectData, { useUpdateProjectData } from '../../../../common/hooks-query/useProjectData';
import { useOnLoadedProjectChange } from '../../../../common/hooks-query/useProjectList';
import { preventEscape } from '../../../../common/utils/keyEvent';
import { cx } from '../../../../common/utils/styleUtils';
import { logoExtensions, validateLogo } from '../../../../common/utils/uploadUtils';
import { documentationUrl } from '../../../../externals';
import * as Panel from '../../panel-utils/PanelUtils';
import { useSettingsForm } from '../../panel-utils/useSettingsForm';
import CustomDataImage from './CustomDataImage';

import style from './ProjectData.module.scss';

/** a picked logo is a file until it is uploaded */
type ProjectFields = Omit<ProjectData, 'logo'> & { logo: File | ProjectData['logo'] };

export default function ProjectData() {
  const { data, status } = useProjectData();
  const { updateProjectData } = useUpdateProjectData();
  // not an error of the form, which would keep it from saving the other fields
  const [logoError, setLogoError] = useState<string | null>(null);

  const {
    onSubmit,
    revert,
    register,
    formState: { isSubmitting, isDirty, errors, dirtyFields },
    watch,
    control,
    setValue,
  } = useSettingsForm<ProjectFields>({
    values: data,
    save: async ({ logo, ...rest }) => {
      setLogoError(null);
      const savedLogo = logo instanceof File ? (await uploadProjectLogo(logo)).data.logoFilename : logo;
      await updateProjectData({ ...rest, logo: savedLogo });
    },
  });

  const { fields, append, remove } = useFieldArray({
    control,
    name: 'custom',
  });

  const logo = watch('logo');
  const logoUrl = useMemo(
    () => (logo instanceof File ? URL.createObjectURL(logo) : `${projectLogoPath}/${logo}`),
    [logo],
  );
  useEffect(() => () => URL.revokeObjectURL(logoUrl), [logoUrl]);

  const handleUploadProjectLogo = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    setLogoError(null);

    if (!file) {
      return;
    }

    try {
      validateLogo(file);
      setValue('logo', file, { shouldDirty: true });
    } catch (error) {
      setLogoError(maybeAxiosError(error));
    } finally {
      // Allow selecting the same local file again after an upload attempt.
      event.target.value = '';
    }
  };

  const uploadInputRef = useRef<HTMLInputElement | null>(null);

  const handleClickUpload = () => {
    uploadInputRef.current?.click();
  };

  const handleDeleteLogo = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setLogoError(null);
    setValue('logo', null, {
      shouldDirty: true,
    });
  };

  const handleAddCustom = () => {
    append({ title: '', value: '', url: '' });
  };

  useOnLoadedProjectChange(() => setLogoError(null));

  const onRevert = () => {
    setLogoError(null);
    revert();
  };

  const isLoading = status === 'pending';

  return (
    // Escape does not revert here, it would discard long texts without asking
    <Panel.Section as='form' onSubmit={onSubmit} onKeyDown={(event) => preventEscape(event)}>
      <Panel.Card>
        <Panel.SubHeader>
          Project data
          <Panel.SaveActions isDirty={isDirty} isSubmitting={isSubmitting} onRevert={onRevert} />
        </Panel.SubHeader>
        <Panel.Section>
          <Panel.Loader isLoading={isLoading} />
          <Panel.Error>{errors.root?.message}</Panel.Error>
          <label>
            Project title
            <Input
              fluid
              className={Panel.pendingClass(dirtyFields.title)}
              maxLength={50}
              placeholder='Project title is shown in production views'
              {...register('title')}
            />
          </label>
          <Panel.Section style={{ marginTop: 0 }}>
            <label>
              Project logo
              <input
                type='file'
                style={{ display: 'none' }}
                accept={logoExtensions.join(',')}
                ref={uploadInputRef}
                onChange={handleUploadProjectLogo}
              />
              <Panel.Card className={cx([style.uploadLogoCard, Panel.pendingClass(dirtyFields.logo)])}>
                {logo ? (
                  <>
                    <img src={logoUrl} />
                    <div className={style.logoActions}>
                      <Button variant='subtle-white' disabled={isSubmitting} onClick={handleClickUpload} type='button'>
                        <IoDownloadOutline />
                        Replace logo
                      </Button>
                      <Button
                        variant='subtle-destructive'
                        disabled={isSubmitting || !logo}
                        onClick={handleDeleteLogo}
                        type='button'
                      >
                        <IoTrash />
                        Delete
                      </Button>
                    </div>
                  </>
                ) : (
                  <Button variant='subtle-white' disabled={isSubmitting} onClick={handleClickUpload} type='button'>
                    <IoDownloadOutline />
                    Upload logo
                  </Button>
                )}
                {logoError && <Panel.Error>{logoError}</Panel.Error>}
              </Panel.Card>
            </label>
          </Panel.Section>

          <label>
            Project description
            <Input
              fluid
              className={Panel.pendingClass(dirtyFields.description)}
              maxLength={100}
              placeholder='Euro Love, Malmö 2024'
              {...register('description')}
            />
          </label>
          <label>
            Project info
            <Textarea
              fluid
              className={Panel.pendingClass(dirtyFields.info)}
              maxLength={150}
              placeholder='Wi-Fi password: 1234'
              resize='vertical'
              {...register('info')}
            />
          </label>
          <label>
            Project QR code URL
            <Input
              fluid
              className={Panel.pendingClass(dirtyFields.url)}
              placeholder={documentationUrl}
              {...register('url')}
            />
          </label>
          <Panel.Section style={{ marginTop: 0 }}>
            <Panel.ListItem>
              <Panel.Field title='Custom data' description='' />
              <Button variant='subtle-white' onClick={handleAddCustom}>
                Add <IoAdd />
              </Button>
            </Panel.ListItem>
            {fields.length > 0 &&
              fields.map((field, idx) => {
                const rowErrors = errors.custom?.[idx] as
                  | {
                      title?: { message?: string };
                      value?: { message?: string };
                    }
                  | undefined;
                return (
                  <div key={field.id} className={style.customDataItem}>
                    <div className={style.titleRow}>
                      <label className={style.title}>
                        Title
                        <Input
                          fluid
                          className={Panel.pendingClass(dirtyFields.custom?.[idx]?.title)}
                          defaultValue={field.title}
                          placeholder='Title of your custom data'
                          {...register(`custom.${idx}.title`, {
                            required: { value: true, message: 'Field cannot be empty' },
                          })}
                        />
                      </label>
                      <Button variant='subtle-destructive' onClick={() => remove(idx)}>
                        <IoTrash />
                        Delete
                      </Button>
                    </div>
                    {rowErrors?.title?.message && <Panel.Error>{rowErrors.title.message}</Panel.Error>}
                    <label>
                      Text
                      <Textarea
                        fluid
                        rows={3}
                        resize='vertical'
                        className={Panel.pendingClass(dirtyFields.custom?.[idx]?.value)}
                        defaultValue={field.value}
                        placeholder='Text of your custom data'
                        {...register(`custom.${idx}.value`, {
                          required: { value: true, message: 'Field cannot be empty' },
                        })}
                      />
                      {rowErrors?.value?.message && <Panel.Error>{rowErrors.value.message}</Panel.Error>}
                    </label>
                    <CustomDataImage
                      initialUrl={field.url}
                      title={field.title}
                      className={Panel.pendingClass(dirtyFields.custom?.[idx]?.url)}
                      inputProps={register(`custom.${idx}.url`)}
                    />
                  </div>
                );
              })}
          </Panel.Section>
        </Panel.Section>
      </Panel.Card>
    </Panel.Section>
  );
}
