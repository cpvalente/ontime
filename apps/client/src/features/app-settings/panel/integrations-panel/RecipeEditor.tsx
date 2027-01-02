import type { AutomationDTO, TimerLifeCycle } from 'ontime-types';
import { type FormEvent, useState } from 'react';

import { addAutomation } from '../../../../common/api/automation';
import { maybeAxiosError } from '../../../../common/api/utils';
import Button from '../../../../common/components/buttons/Button';
import Info from '../../../../common/components/info/Info';
import Input from '../../../../common/components/input/input/Input';
import Modal from '../../../../common/components/modal/Modal';
import Select from '../../../../common/components/select/Select';
import useAutomationSettings from '../../../../common/hooks-query/useAutomationSettings';
import useCustomFields from '../../../../common/hooks-query/useCustomFields';
import { isOntimeCloud } from '../../../../externals';
import * as Panel from '../../panel-utils/PanelUtils';
import {
  type AutomationRecipe,
  defaultValues,
  eventFieldOptions,
  findInvalidField,
  forOntimeCloud,
  recipeGroups,
} from './automationRecipes';
import { cycles, exitFieldOnEnter } from './automationUtils';
import RecipeList from './RecipeList';
import RecipePreview from './RecipePreview';

import style from './RecipeEditor.module.scss';

const availableGroups = isOntimeCloud ? forOntimeCloud(recipeGroups) : recipeGroups;
const triggerOptions = [{ value: null, label: 'Nothing, I will add a trigger' }, ...cycles];
const formId = 'recipe-form';

interface RecipeEditorProps {
  onClose: () => void;
}

export default function RecipeEditor({ onClose }: RecipeEditorProps) {
  const { refetch } = useAutomationSettings();
  const { data: customFields } = useCustomFields();
  const [recipe, setRecipe] = useState<AutomationRecipe | null>(null);
  const [title, setTitle] = useState('');
  const [values, setValues] = useState<Record<string, string>>({});
  const [trigger, setTrigger] = useState<TimerLifeCycle | null>(null);
  const [error, setError] = useState<string>();
  const [isSubmitting, setIsSubmitting] = useState(false);

  const pickRecipe = (picked: AutomationRecipe) => {
    setRecipe(picked);
    setTitle(picked.title);
    setValues(defaultValues(picked));
    setTrigger(picked.trigger);
    setError(undefined);
  };

  // what the form would create, also shown as the preview while it is not yet valid
  const automation: AutomationDTO | null = recipe && {
    title: title.trim(),
    triggers: trigger === null ? [] : [trigger],
    ...recipe.build(Object.fromEntries(recipe.fields.map(({ key }) => [key, (values[key] ?? '').trim()]))),
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!recipe || !automation) return;

    const invalid = automation.title === '' ? 'Title is required' : findInvalidField(recipe, values);
    setError(invalid);
    if (invalid) return;

    setIsSubmitting(true);
    try {
      await addAutomation(automation);
      onClose();
    } catch (submitError) {
      setError(maybeAxiosError(submitError));
    } finally {
      setIsSubmitting(false);
      refetch();
    }
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      showBackdrop
      showCloseButton
      size={recipe ? 'large' : 'compact'}
      title={recipe ? recipe.title : 'New automation from a recipe'}
      bodyElements={
        recipe ? (
          <form id={formId} onSubmit={handleSubmit} onKeyDown={exitFieldOnEnter} className={style.form}>
            <Panel.Description>{recipe.description}</Panel.Description>
            {recipe.warning && <Info type='warning'>{recipe.warning}</Info>}
            <label>
              <Panel.Description>Title</Panel.Description>
              <Input value={title} onChange={(event) => setTitle(event.target.value)} fluid autoFocus />
            </label>
            <div className={style.fields}>
              {recipe.fields.map((field) => (
                <label key={field.key}>
                  <Panel.Description>{field.label}</Panel.Description>
                  {field.kind === 'eventField' ? (
                    <Select<string | null>
                      value={values[field.key] || null}
                      onValueChange={(value) => setValues((prev) => ({ ...prev, [field.key]: value ?? '' }))}
                      options={eventFieldOptions(field.builtIn, customFields)}
                      fluid
                    />
                  ) : (
                    <Input
                      value={values[field.key]}
                      onChange={(event) => setValues((prev) => ({ ...prev, [field.key]: event.target.value }))}
                      inputMode={field.kind === 'port' ? 'numeric' : undefined}
                      placeholder={field.kind === 'host' ? 'eg: 192.168.1.10' : undefined}
                      fluid
                    />
                  )}
                </label>
              ))}
              <label>
                <Panel.Description>Run on</Panel.Description>
                <Select<TimerLifeCycle | null>
                  value={trigger}
                  onValueChange={setTrigger}
                  options={triggerOptions}
                  fluid
                />
              </label>
            </div>
            {automation && <RecipePreview automation={automation} />}
          </form>
        ) : (
          <RecipeList groups={availableGroups} onPick={pickRecipe} />
        )
      }
      footerElements={
        recipe ? (
          <>
            {error && <Panel.Error>{error}</Panel.Error>}
            <Button disabled={isSubmitting} onClick={() => setRecipe(null)}>
              Back
            </Button>
            <Button variant='primary' type='submit' form={formId} loading={isSubmitting}>
              Create
            </Button>
          </>
        ) : undefined
      }
    />
  );
}
