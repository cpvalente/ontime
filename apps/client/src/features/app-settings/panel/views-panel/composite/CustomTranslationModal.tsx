import { TranslationObject, langEn } from 'ontime-types';
import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';

import { postUserTranslation } from '../../../../../common/api/assets';
import { maybeAxiosError } from '../../../../../common/api/utils';
import Button from '../../../../../common/components/buttons/Button';
import Info from '../../../../../common/components/info/Info';
import Input from '../../../../../common/components/input/input/Input';
import Modal from '../../../../../common/components/modal/Modal';
import { useCustomTranslation } from '../../../../../common/hooks-query/useCustomTranslation';
import { useOnLoadedProjectChange } from '../../../../../common/hooks-query/useProjectList';
import * as Panel from '../../../panel-utils/PanelUtils';
import OtherProjectWarning from './OtherProjectWarning';

import style from './CustomTranslationModal.module.scss';

interface CustomTranslationModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function CustomTranslationModal({ isOpen, onClose }: CustomTranslationModalProps) {
  const { data: userTranslation } = useCustomTranslation();
  const [isOtherProject, setIsOtherProject] = useState(false);
  const customTranslationFormValues = useMemo(() => toFormValues(userTranslation), [userTranslation]);

  const {
    handleSubmit,
    register,
    reset,
    formState: { isSubmitting, isDirty, errors, isValid },
    setError,
  } = useForm({
    defaultValues: customTranslationFormValues,
    mode: 'onChange',
  });

  // the translations belong to the project, edits of the previous one are not saved into the next
  // unsaved ones stay on screen, so they can be copied
  useOnLoadedProjectChange(() => {
    if (!isOpen) return;
    if (isDirty) {
      setIsOtherProject(true);
    } else {
      onClose();
    }
  });

  // keep data up to date, the translations of the next project can arrive before we know it was loaded
  useEffect(() => {
    if (isOpen) {
      reset(customTranslationFormValues, { keepDirtyValues: true });
    }
  }, [customTranslationFormValues, isOpen, reset]);

  const handleClose = () => {
    setIsOtherProject(false);
    reset(customTranslationFormValues);
    onClose();
  };

  const onSubmit = async (formData: Record<string, string>) => {
    if (isOtherProject) return;
    try {
      const translationData: Record<string, string> = {};
      Object.keys(formData).forEach((key) => {
        translationData[toApiKey(key)] = formData[key];
      });

      await postUserTranslation(translationData as TranslationObject);
      reset(formData);
    } catch (error) {
      setError('root', { message: maybeAxiosError(error) });
    }
  };

  const resetToEnglish = () => {
    reset(toFormValues(langEn), { keepDefaultValues: true });
  };

  return (
    <Modal
      title='Edit custom translations'
      isOpen={isOpen}
      onClose={handleClose}
      showCloseButton
      showBackdrop
      bodyElements={
        <Panel.Section as='form' onSubmit={handleSubmit(onSubmit)} id='custom-translations-form'>
          <Info>Select &quot;Custom&quot; as the views language to use these translations.</Info>
          <Panel.ListGroup>
            {Object.entries(langEn).map(([key, value]) => (
              <Panel.ListItem key={key}>
                <Panel.Field title={value} description='' error={errors[toFormKey(key)]?.message} />
                <Input
                  maxLength={150}
                  {...register(toFormKey(key), {
                    required: 'This field is required',
                  })}
                  placeholder={value}
                />
              </Panel.ListItem>
            ))}
          </Panel.ListGroup>
        </Panel.Section>
      }
      footerElements={
        <div className={style.footer}>
          {isOtherProject && <OtherProjectWarning />}
          {errors?.root && <Panel.Error>{errors.root.message}</Panel.Error>}
          <Panel.InlineElements align='apart'>
            <Button variant='ghosted' onClick={resetToEnglish} disabled={isOtherProject || isSubmitting}>
              Reset to English
            </Button>
            <Panel.InlineElements>
              <Button onClick={handleClose}>Cancel</Button>
              <Button
                variant='primary'
                type='submit'
                form='custom-translations-form'
                disabled={isOtherProject || isSubmitting || !isDirty || !isValid}
                loading={isSubmitting}
              >
                Save changes
              </Button>
            </Panel.InlineElements>
          </Panel.InlineElements>
        </div>
      }
    />
  );
}

function toFormValues(translation: Partial<TranslationObject>) {
  const values: Record<string, string> = {};
  Object.keys(langEn).forEach((key) => {
    values[toFormKey(key)] = translation[key as keyof TranslationObject] || '';
  });
  return values;
}

function toFormKey(key: string) {
  return key.replace('.', '_');
}

function toApiKey(key: string) {
  return key.replace('_', '.');
}
