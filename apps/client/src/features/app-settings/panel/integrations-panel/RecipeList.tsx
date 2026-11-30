import { useState } from 'react';
import { IoChevronDown } from 'react-icons/io5';

import Input from '../../../../common/components/input/input/Input';
import Tag from '../../../../common/components/tag/Tag';
import { lifecycleLabels } from '../../../../common/constants/timerLifecycle';
import { summariseOutputs } from '../../../../common/utils/automationOutputs';
import { cx } from '../../../../common/utils/styleUtils';
import * as Panel from '../../panel-utils/PanelUtils';
import { type AutomationRecipe, defaultValues, type RecipeGroup, searchRecipes } from './automationRecipes';

import style from './RecipeList.module.scss';

interface RecipeListProps {
  groups: RecipeGroup[];
  onPick: (recipe: AutomationRecipe) => void;
}

export default function RecipeList({ groups, onPick }: RecipeListProps) {
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const results = searchRecipes(groups, query);
  const isSearching = query.trim() !== '';

  const toggle = (software: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (!next.delete(software)) next.add(software);
      return next;
    });
  };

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
      {results.length === 0 && <Panel.Description>No recipes match "{query.trim()}"</Panel.Description>}
      {results.map(({ software, recipes }) => {
        // a search shows every match, collapsed groups included
        const isOpen = isSearching || expanded.has(software);
        return (
          <section key={software} className={style.group}>
            <button
              type='button'
              className={style.groupHeader}
              aria-expanded={isOpen}
              disabled={isSearching}
              onClick={() => toggle(software)}
            >
              <IoChevronDown className={cx([style.chevron, !isOpen && style.closed])} />
              {software}
              <span className={style.count}>{recipes.length}</span>
            </button>
            {isOpen &&
              recipes.map((recipe) => (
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
          </section>
        );
      })}
    </div>
  );
}

/** the group already names the software, eg: "QLab: GO" is listed as "GO" under QLab */
function withoutPrefix(title: string, software: string): string {
  const prefix = `${software}: `;
  return title.startsWith(prefix) ? title.slice(prefix.length) : title;
}
