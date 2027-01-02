import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';

import { PROJECT_DATA } from '../../../../common/api/constants';
import { patchData, readProject } from '../../../../common/api/projects';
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

const sections: { key: keyof ProjectMergeFormValues; title: string; description: string }[] = [
  { key: 'project', title: 'Project data', description: 'Title, description, info, URL and custom data' },
  { key: 'rundowns', title: 'Rundowns and custom fields', description: 'All rundowns and the custom fields they use' },
  { key: 'viewSettings', title: 'View settings', description: 'How the views look and behave' },
  { key: 'urlPresets', title: 'URL presets', description: 'Saved addresses for views with their options' },
  { key: 'automation', title: 'Automations', description: 'Automations and their triggers' },
];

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
      title='Merge project'
      bodyElements={
        <form id={formId} onSubmit={handleSubmit(handleSubmitCreate)}>
          <Panel.Section>
            <Panel.Description>
              Select the sections from <span className={style.sourceFile}>{`"${name}"`}</span> that you want to merge
              into the loaded project <span className={style.sourceFile}>{`"${loadedProjectName}"`}</span>. The logo,
              custom views, CSS override and translations are not merged.
            </Panel.Description>

            <Info type='warning'>
              <Info.Title>Back up before merging</Info.Title>
              <Info.Body>
                Merging stops playback and can overwrite project data. Duplicate the loaded project first to keep a
                recovery point.
              </Info.Body>
            </Info>

            <Panel.ListGroup>
              {sections.map(({ key, title, description }) => (
                <Panel.ListItem key={key}>
                  <label className={style.optionRow}>
                    <Panel.Field title={title} description={description} />
                    <Switch
                      size='large'
                      checked={watch(key)}
                      onCheckedChange={(value: boolean) => setValue(key, value, { shouldDirty: true })}
                    />
                  </label>
                </Panel.ListItem>
              ))}
            </Panel.ListGroup>
          </Panel.Section>
        </form>
      }
      footerElements={
        <>
          {error && <Panel.Error>{error}</Panel.Error>}
          <Button onClick={onClose} variant='subtle-white' disabled={isSubmitting}>
            Cancel
          </Button>
          <Button type='submit' form={formId} disabled={!isValid || !isDirty} loading={isSubmitting} variant='primary'>
            Merge project
          </Button>
        </>
      }
    />
  );
}
