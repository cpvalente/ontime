import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { recipeGroups } from '../automationRecipes';
import RecipeList from '../RecipeList';

const recipeTitles = () =>
  Array.from(document.querySelectorAll('[role="tabpanel"] button')).map(
    (button) => button.querySelector('span')?.firstChild?.textContent,
  );

describe('RecipeList', () => {
  let root: Root;
  let container: HTMLDivElement;

  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
  });

  it('shows the recipes of one software at a time, and the matching software while searching', async () => {
    await act(async () => root.render(createElement(RecipeList, { groups: recipeGroups, onPick: vi.fn() })));
    expect(document.querySelectorAll('[role="tab"]')).toHaveLength(recipeGroups.length);
    expect(recipeTitles()).toHaveLength(recipeGroups[0].recipes.length);

    const search = document.querySelector('input')!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(search, 'qlab go');
      search.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(Array.from(document.querySelectorAll('[role="tab"]')).map((tab) => tab.textContent)).toEqual(['QLab1']);
    expect(recipeTitles()).toEqual(['GO']);
  });
});
