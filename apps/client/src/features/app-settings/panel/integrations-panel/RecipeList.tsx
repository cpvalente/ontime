import { Tabs } from '@base-ui/react/tabs';
import { useState } from 'react';

import Input from '../../../../common/components/input/input/Input';
import Tag from '../../../../common/components/tag/Tag';
import { lifecycleLabels } from '../../../../common/constants/timerLifecycle';
import { summariseOutputs } from '../../../../common/utils/automationOutputs';
import * as Panel from '../../panel-utils/PanelUtils';
import { type AutomationRecipe, defaultValues, type RecipeGroup, searchRecipes } from './automationRecipes';

import style from './RecipeList.module.scss';

interface RecipeListProps {
  groups: RecipeGroup[];
  onPick: (recipe: AutomationRecipe) => void;
}

export default function RecipeList({ groups, onPick }: RecipeListProps) {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(groups[0]?.software);
  const results = searchRecipes(groups, query);
  const active = results.some(({ software }) => software === selected) ? selected : results[0]?.software;

  return (
    <div className={style.list}>
      <Input
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder='Search recipes'
        aria-label='Search recipes'
        fluid
        autoFocus
      />
      {results.length === 0 ? (
        <Panel.Description>No recipes match "{query.trim()}"</Panel.Description>
      ) : (
        <Tabs.Root value={active} onValueChange={(value: string) => setSelected(value)} className={style.tabs}>
          <Tabs.List className={style.tabList}>
            {results.map(({ software, recipes }) => (
              <Tabs.Tab key={software} value={software} className={style.tab}>
                {software}
                <span className={style.count}>{recipes.length}</span>
              </Tabs.Tab>
            ))}
          </Tabs.List>
          {results.map(({ software, recipes }) => (
            <Tabs.Panel key={software} value={software} className={style.panel}>
              {recipes.map((recipe) => (
                <button key={recipe.title} type='button' className={style.recipe} onClick={() => onPick(recipe)}>
                  <span className={style.title}>
                    {withoutPrefix(recipe.title, software)}
                    <span className={style.description}>{recipe.description}</span>
                  </span>
                  <span className={style.tags}>
                    {summariseOutputs(recipe.build(defaultValues(recipe)).outputs).map(({ type, label }) => (
                      <Tag key={type}>{label}</Tag>
                    ))}
                  </span>
                  <span className={style.tags}>
                    <Tag>{lifecycleLabels[recipe.trigger]}</Tag>
                  </span>
                </button>
              ))}
            </Tabs.Panel>
          ))}
        </Tabs.Root>
      )}
    </div>
  );
}

/** the tab already names the software, eg: "QLab: GO" is listed as "GO" under QLab */
function withoutPrefix(title: string, software: string): string {
  const prefix = `${software}: `;
  return title.startsWith(prefix) ? title.slice(prefix.length) : title;
}
