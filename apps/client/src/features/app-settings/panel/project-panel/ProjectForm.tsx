import { useEffect } from 'react';
import { useForm } from 'react-hook-form';

import Button from '../../../../common/components/buttons/Button';
import Input from '../../../../common/components/input/input/Input';
import { preventEscape } from '../../../../common/utils/keyEvent';
import * as Panel from '../../panel-utils/PanelUtils';

import style from './ProjectPanel.module.scss';

export type ProjectFormValues = {
  name: string;
};

interface ProjectFormProps {
  action: 'duplicate' | 'rename' | 'merge';
  name: string;
  onCancel: () => void;
  onSubmit: (values: ProjectFormValues) => Promise<void>;
}

export default function ProjectForm({ action, name, onSubmit, onCancel }: ProjectFormProps) {
  const {
    handleSubmit,
    register,
    formState: { isSubmitting, isDirty, isValid },
    setFocus,
  } = useForm<ProjectFormValues>({
    defaultValues: { name },
    values: { name },
    resetOptions: {
      keepDirtyValues: true,
    },
  });

  useEffect(() => {
    setFocus('name');
  }, [setFocus]);

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      onKeyDown={(event) => preventEscape(event, onCancel)}
      className={style.form}
    >
      <Input
        className={style.formInput}
        id='name'
        placeholder='Enter new name'
        maxLength={100}
        {...register('name', { required: true, maxLength: 100 })}
      />
      <Panel.InlineElements relation='inner'>
        <Button onClick={onCancel} variant='subtle-white' disabled={isSubmitting}>
          Cancel
        </Button>
        <Button
          variant='primary'
          disabled={!isDirty || !isValid || isSubmitting}
          type='submit'
          className={style.saveButton}
        >
          {action}
        </Button>
      </Panel.InlineElements>
    </form>
  );
}
