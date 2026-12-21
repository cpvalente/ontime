import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';

import { PROJECT_DATA } from '../../../../common/api/constants';
import { patchData, readProject } from '../../../../common/api/db';
import { maybeAxiosError } from '../../../../common/api/utils';
import Button from '../../../../common/components/buttons/Button';
import Info from '../../../../common/components/info/Info';
import Modal from '../../../../common/components/modal/Modal';
import Switch from '../../../../common/components/switch/Switch';
import { useLoadedProjectName, useOnLoadedProjectChange } from '../../../../common/hooks-query/useProjectList';
import * as Panel from '../../panel-utils/PanelUtils';
import { makeProjectPatch } from './project.utils';

import style from './ProjectPanel.module.scss';

const formId = 'project-merge-form';

interface ProjectMergeFromProps {
  onClose: () => void;
  projectId: string;
  name: string;
}

type ProjectMergeFormValues = {
  project: boolean;
  rundowns: boolean;
  viewSettings: boolean;
  urlPresets: boolean;
  automation: boolean;
};

export default function ProjectMergeForm({ onClose, projectId, name }: ProjectMergeFromProps) {
  const [error, setError] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const loadedProjectName = useLoadedProjectName();

  // the sections were picked for the project which was loaded
  useOnLoadedProjectChange(onClose);

  const {
    handleSubmit,
    watch,
    setValue,
    formState: { isSubmitting, isValid, isDirty },
  } = useForm<ProjectMergeFormValues>({
    defaultValues: {
      project: false,
      rundowns: false,
      viewSettings: false,
      urlPresets: false,
      automation: false,
    },
    resetOptions: {
      keepDirtyValues: true,
    },
  });

  const handleSubmitCreate = async (values: ProjectMergeFormValues) => {
    const allFalse = Object.values(values).every((value) => !value);
    if (allFalse) {
      setError('At least one option must be selected');
      return;
    }

    try {
      setError(null);

      // the server migrates files saved by older versions
      const { data } = await readProject(projectId);
      const patch = await makeProjectPatch(data, values);

      // request patch
      await patchData(patch);
      await queryClient.invalidateQueries({ queryKey: PROJECT_DATA });
      onClose();
    } catch (error) {
      setError(maybeAxiosError(error));
    }
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      showBackdrop
      showCloseButton
      size='compact'
      title='Partial project merge'
      bodyElements={
        <form id={formId} onSubmit={handleSubmit(handleSubmitCreate)}>
          <Panel.Section className={style.mergeBody}>
            <div className={style.mergeIntro}>
              <Panel.Description>
                Select the sections from <span className={style.sourceFile}>{`"${name}"`}</span> that you want to merge
                into the loaded project <span className={style.sourceFile}>{`"${loadedProjectName}"`}</span>. The logo,
                custom views, CSS override and translations are not merged.
              </Panel.Description>
            </div>

            <Info type='warning' className={style.mergeWarningInfo}>
              <Info.Title>Back up before merging</Info.Title>
              <Info.Body>
                Merging can overwrite project data. Duplicate the loaded project first to keep a recovery point.
              </Info.Body>
            </Info>

            <Panel.ListGroup className={style.optionList}>
              <Panel.ListItem>
                <label className={style.optionRow}>
                  <div className={style.optionCopy}>
                    <span className={style.optionTitle}>Project data</span>
                    <span className={style.optionBody}>Core project metadata and settings.</span>
                  </div>
                  <Switch
                    size='large'
                    checked={watch('project')}
                    onCheckedChange={(value: boolean) => setValue('project', value, { shouldDirty: true })}
                  />
                </label>
              </Panel.ListItem>
              <Panel.ListItem>
                <label className={style.optionRow}>
                  <div className={style.optionCopy}>
                    <span className={style.optionTitle}>Rundown + Custom Fields</span>
                    <span className={style.optionBody}>Copies all rundowns and any associated custom fields.</span>
                  </div>
                  <Switch
                    size='large'
                    checked={watch('rundowns')}
                    onCheckedChange={(value: boolean) => setValue('rundowns', value, { shouldDirty: true })}
                  />
                </label>
              </Panel.ListItem>
              <Panel.ListItem>
                <label className={style.optionRow}>
                  <div className={style.optionCopy}>
                    <span className={style.optionTitle}>View Settings</span>
                    <span className={style.optionBody}>View configuration, and display preferences.</span>
                  </div>
                  <Switch
                    size='large'
                    checked={watch('viewSettings')}
                    onCheckedChange={(value: boolean) => setValue('viewSettings', value, { shouldDirty: true })}
                  />
                </label>
              </Panel.ListItem>
              <Panel.ListItem>
                <label className={style.optionRow}>
                  <div className={style.optionCopy}>
                    <span className={style.optionTitle}>URL presets</span>
                    <span className={style.optionBody}>Saved links and preset launch parameters.</span>
                  </div>
                  <Switch
                    size='large'
                    checked={watch('urlPresets')}
                    onCheckedChange={(value: boolean) => setValue('urlPresets', value, { shouldDirty: true })}
                  />
                </label>
              </Panel.ListItem>
              <Panel.ListItem>
                <label className={style.optionRow}>
                  <div className={style.optionCopy}>
                    <span className={style.optionTitle}>Automation Settings</span>
                    <span className={style.optionBody}>Triggers and automation configuration.</span>
                  </div>
                  <Switch
                    size='large'
                    checked={watch('automation')}
                    onCheckedChange={(value: boolean) => setValue('automation', value, { shouldDirty: true })}
                  />
                </label>
              </Panel.ListItem>
            </Panel.ListGroup>
          </Panel.Section>
        </form>
      }
      footerElements={
        <div className={style.footerContent}>
          {error && <Panel.Error>{error}</Panel.Error>}
          <div className={style.footerActions}>
            <Button onClick={onClose} variant='ghosted' disabled={isSubmitting}>
              Cancel
            </Button>
            <Button
              type='submit'
              form={formId}
              disabled={!isValid || !isDirty}
              loading={isSubmitting}
              variant='primary'
            >
              Merge
            </Button>
          </div>
        </div>
      }
    />
  );
}
