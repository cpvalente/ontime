import { type FieldValues, useForm } from 'react-hook-form';

import { maybeAxiosError } from '../../../common/api/utils';
import { useOnLoadedProjectChange } from '../../../common/hooks-query/useProjectList';

interface SettingsFormOptions<T extends FieldValues> {
  /** what the server has */
  values: T;
  save: (formData: T) => Promise<unknown>;
}

/**
 * A form over data which the server has
 * An edit stays until it is saved, reverted or another project is loaded, all else follows the server
 */
export function useSettingsForm<T extends FieldValues>({ values, save }: SettingsFormOptions<T>) {
  const form = useForm<T>({
    mode: 'onChange',
    values,
    // applies to every reset, also the ones we call
    resetOptions: { keepDirtyValues: true, keepErrors: true },
  });
  const { handleSubmit, reset, resetDefaultValues, setError } = form;

  /** to what was last saved, the query can still hold what was there before */
  const revert = () => reset(undefined, { keepDirtyValues: false, keepErrors: false });
  useOnLoadedProjectChange(revert);

  const onSubmit = handleSubmit(async (formData) => {
    try {
      await save(formData);
      // what was sent is no longer pending, what was typed while saving is
      resetDefaultValues(formData);
    } catch (error) {
      setError('root', { message: maybeAxiosError(error) });
    }
  });

  return { ...form, onSubmit, revert };
}
