import { type Automation, type AutomationDTO, TimerLifeCycle } from 'ontime-types';
import { type FormEvent, useRef, useState } from 'react';

import { addAutomation, addTrigger, editAutomation } from '../../../../common/api/automation';
import { maybeAxiosError } from '../../../../common/api/utils';
import Button from '../../../../common/components/buttons/Button';
import Checkbox from '../../../../common/components/checkbox/Checkbox';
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
  listedRecipes,
  recipeGroups,
} from './automationRecipes';
import { cycles } from './automationUtils';
import RecipeList from './RecipeList';

import style from './RecipeEditor.module.scss';

const availableGroups = isOntimeCloud ? forOntimeCloud(listedRecipes(recipeGroups)) : listedRecipes(recipeGroups);
const triggerOptions = [{ value: null, label: 'Nothing, I will add a trigger' }, ...cycles];
const formId = 'recipe-form';

interface RecipeEditorProps {
  /** an automation made from a recipe, which opens straight in that recipe's form */
  editing?: { automation: Automation; recipe: AutomationRecipe };
  onConvert: (automation: Automation) => void;
  onClose: () => void;
}

export default function RecipeEditor({ editing, onConvert, onClose }: RecipeEditorProps) {
  const { refetch } = useAutomationSettings();
  const { data: customFields } = useCustomFields();
  const [recipe, setRecipe] = useState<AutomationRecipe | null>(editing?.recipe ?? null);
  const [title, setTitle] = useState(editing?.automation.title ?? '');
  const [values, setValues] = useState<Record<string, string>>(() =>
    // recipes can gain fields after an automation was made from them
    editing ? { ...defaultValues(editing.recipe), ...editing.automation.recipe?.values } : {},
  );
  const [trigger, setTrigger] = useState<TimerLifeCycle | null>(null);
  const [skipOnResume, setSkipOnResume] = useState(true);
  const [error, setError] = useState<string>();
  const [isSubmitting, setIsSubmitting] = useState(false);
  // a retry after the trigger failed must not create the automation twice
  const createdId = useRef<string | null>(null);

  const pickRecipe = (picked: AutomationRecipe) => {
    setRecipe(picked);
    setTitle(picked.title);
    setValues(defaultValues(picked));
    setTrigger(picked.trigger);
    setSkipOnResume(true);
    setError(undefined);
    // TODO: an automation created before its trigger failed is left behind when the user goes back and picks again
    createdId.current = null;
  };

  /** builds the automation from the form, or shows why it cannot */
  const buildAutomation = (): AutomationDTO | null => {
    if (!recipe) return null;
    // only the recipe's current fields, values for fields it no longer has are dropped
    const trimmed = Object.fromEntries(recipe.fields.map(({ key }) => [key, (values[key] ?? '').trim()]));
    const invalid = title.trim() === '' ? 'Title is required' : findInvalidField(recipe, trimmed);
    if (invalid) {
      setError(invalid);
      return null;
    }
    setError(undefined);
    return { title: title.trim(), ...recipe.build(trimmed), recipe: { id: recipe.id, values: trimmed } };
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const automation = buildAutomation();
    if (!automation) return;

    setIsSubmitting(true);
    let isAutomationSaved = false;
    try {
      if (editing) {
        await editAutomation(editing.automation.id, { id: editing.automation.id, ...automation });
        onClose();
        return;
      }
      if (createdId.current === null) {
        createdId.current = (await addAutomation(automation)).id;
      } else {
        await editAutomation(createdId.current, { id: createdId.current, ...automation });
      }
      isAutomationSaved = true;
      if (trigger !== null) {
        await addTrigger({
          title: automation.title,
          trigger,
          automationId: createdId.current,
          skipOnResume: trigger === TimerLifeCycle.onStart && skipOnResume,
        });
      }
      onClose();
    } catch (submitError) {
      const message = maybeAxiosError(submitError);
      setError(isAutomationSaved ? `Automation saved, but its trigger failed: ${message}` : message);
    } finally {
      setIsSubmitting(false);
      refetch();
    }
  };

  const handleConvert = async () => {
    if (!editing) return;
    const automation = buildAutomation();
    if (!automation) return;

    const { recipe: _recipe, ...regular } = automation;
    setIsSubmitting(true);
    try {
      onConvert(await editAutomation(editing.automation.id, { id: editing.automation.id, ...regular }));
    } catch (convertError) {
      setError(maybeAxiosError(convertError));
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
      size='compact'
      title={recipe ? recipe.title : 'New automation from a recipe'}
      bodyElements={
        recipe ? (
          <form id={formId} onSubmit={handleSubmit} className={style.form}>
            <Panel.Description>{recipe.description}</Panel.Description>
            {editing && recipe.deprecated && (
              <Info type='warning'>
                This recipe has been replaced. The automation keeps working as it is. Create a new automation from a
                recipe to use the newer version, or convert this one to keep editing it.
              </Info>
            )}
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
              {!editing && (
                <label>
                  <Panel.Description>Run on</Panel.Description>
                  <Select<TimerLifeCycle | null>
                    value={trigger}
                    onValueChange={setTrigger}
                    options={triggerOptions}
                    fluid
                  />
                </label>
              )}
            </div>
            {!editing && trigger === TimerLifeCycle.onStart && (
              <label className={style.checkboxField}>
                <Checkbox checked={skipOnResume} onCheckedChange={setSkipOnResume} />
                Skip when resuming from pause
              </label>
            )}
            {editing && (
              <Panel.Description>
                Convert it to edit its filters and outputs directly. It can no longer be edited as a recipe.
              </Panel.Description>
            )}
          </form>
        ) : (
          <RecipeList groups={availableGroups} onPick={pickRecipe} />
        )
      }
      footerElements={
        recipe ? (
          <>
            {error && <Panel.Error>{error}</Panel.Error>}
            {editing ? (
              <>
                <Button disabled={isSubmitting} onClick={handleConvert}>
                  Convert to regular automation
                </Button>
                <Button disabled={isSubmitting} onClick={onClose}>
                  Cancel
                </Button>
              </>
            ) : (
              <Button disabled={isSubmitting} onClick={() => setRecipe(null)}>
                Back
              </Button>
            )}
            <Button variant='primary' type='submit' form={formId} loading={isSubmitting}>
              {editing ? 'Save' : 'Create'}
            </Button>
          </>
        ) : undefined
      }
    />
  );
}
