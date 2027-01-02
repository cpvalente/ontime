import { QuickStartData } from 'ontime-types';
import { isPlaybackActive } from 'ontime-utils';
import { useRef } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router';

import { quickProject } from '../../../common/api/projects';
import { invalidateAllCaches, maybeAxiosError } from '../../../common/api/utils';
import Button from '../../../common/components/buttons/Button';
import Info from '../../../common/components/info/Info';
import Input from '../../../common/components/input/input/Input';
import Modal from '../../../common/components/modal/Modal';
import Select from '../../../common/components/select/Select';
import useSettings from '../../../common/hooks-query/useSettings';
import { usePlayback } from '../../../common/hooks/useSocket';
import { AppMode } from '../../../ontimeConfig';
import { builtInLanguageOptions } from '../../../translation/languages';
import * as Panel from '../panel-utils/PanelUtils';
import { getQuickStartDefaults } from './quickStart.utils';

import style from './QuickStart.module.scss';

interface QuickStartProps {
  onCancel: () => void;
  /** called once the editor shows the new project */
  onCreated?: () => void;
}

export default function QuickStart({ onCancel, onCreated }: QuickStartProps) {
  const navigate = useNavigate();
  const { data: settings } = useSettings();
  const isTimerActive = isPlaybackActive(usePlayback());
  const {
    handleSubmit,
    register,
    formState: { errors, isSubmitting },
    watch,
    setError,
    setValue,
  } = useForm<QuickStartData>({
    values: getQuickStartDefaults(settings),
    resetOptions: {
      keepDirtyValues: true,
    },
  });

  const nameRef = useRef<HTMLInputElement>(null);
  const { ref: registerName, ...nameField } = register('project.title');

  const onSubmit = async (formData: QuickStartData) => {
    try {
      await quickProject(formData);
      await invalidateAllCaches();
      // the new rundown is empty, so it opens ready to be written
      navigate(`/editor?mode=${AppMode.Edit}`);
      onCreated?.();
    } catch (error) {
      setError('root', { message: maybeAxiosError(error) });
    }
  };

  return (
    <Modal
      isOpen
      onClose={onCancel}
      showBackdrop
      showCloseButton
      size='small'
      initialFocus={nameRef}
      title='Create project'
      bodyElements={
        <form onSubmit={handleSubmit(onSubmit)} id='quick-start' className={style.form}>
          <label>
            <Panel.Field title='Project name' />
            <Input
              ref={(element) => {
                registerName(element);
                nameRef.current = element;
              }}
              maxLength={100}
              placeholder='untitled'
              fluid
              {...nameField}
            />
            <Panel.Description>Also shown as the title in views</Panel.Description>
          </label>
          <label>
            <Panel.Field title='First rundown' />
            <Input maxLength={64} placeholder='Default' fluid {...register('rundown.title')} />
            <Panel.Description>You can add more rundowns later, such as one for each stage or day</Panel.Description>
          </label>
          <div className={style.columns}>
            <label>
              <Panel.Field title='Time format' />
              <Select
                fluid
                value={watch('settings.timeFormat')}
                onValueChange={(value: '12' | '24' | null) => {
                  if (value === null) return;
                  setValue('settings.timeFormat', value, { shouldDirty: true });
                }}
                options={[
                  { value: '12', label: '12 hours 11:00:10 PM' },
                  { value: '24', label: '24 hours 23:00:10' },
                ]}
              />
            </label>
            <label>
              <Panel.Field title='Views language' />
              <Select
                fluid
                value={watch('settings.language')}
                onValueChange={(value: string | null) => {
                  if (value === null) return;
                  setValue('settings.language', value, { shouldDirty: true });
                }}
                options={builtInLanguageOptions}
              />
            </label>
          </div>
          {isTimerActive && <Info type='warning'>The running timer will stop.</Info>}
        </form>
      }
      footerElements={
        <>
          <Panel.Error>{errors.root?.message}</Panel.Error>
          <Button variant='subtle-white' onClick={onCancel}>
            Cancel
          </Button>
          <Button variant='primary' type='submit' form='quick-start' loading={isSubmitting}>
            Create project
          </Button>
        </>
      }
    />
  );
}
