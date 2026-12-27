import { OntimeView, URLPreset } from 'ontime-types';
import { useSearchParams } from 'react-router';

import { useViewUrlPresets } from '../../hooks-query/useUrlPresets';
import { keepNavigationParams, reservedParams } from '../../stores/savedViewParams';
import { cx } from '../../utils/styleUtils';
import { parseUrlPresetAlias } from '../../utils/urlPresets';
import Button from '../buttons/Button';
import Eyebrow from '../eyebrow/Eyebrow';

import style from './ViewParamsPresets.module.scss';

/**
 * Shows a list of presets for the current view
 */
export function ViewParamsPresets({ target }: { target: OntimeView }) {
  const { viewPresets } = useViewUrlPresets(target);
  const [searchParams, setSearchParams] = useSearchParams();
  const alias = parseUrlPresetAlias(searchParams.get('alias'));

  const handleRecall = (preset: URLPreset) => {
    const newSearch = new URLSearchParams(keepNavigationParams(preset.search, searchParams.toString()));
    // keep the access token and navigation lock of the current link
    reservedParams.forEach((key) => {
      const value = searchParams.get(key);
      if (value !== null) newSearch.set(key, value);
    });
    newSearch.set('alias', preset.alias);
    setSearchParams(newSearch);
  };

  if (viewPresets.length === 0) {
    return null;
  }

  return (
    <div className={style.presets}>
      <Eyebrow className={style.title}>Saved presets</Eyebrow>
      <div className={style.presetList}>
        {viewPresets.map((preset) => {
          const isCurrent = alias === preset.alias;
          return (
            <Button
              key={preset.alias}
              variant='ghosted-white'
              className={cx([style.preset, isCurrent && style.current])}
              aria-current={isCurrent}
              onClick={() => handleRecall(preset)}
            >
              {preset.alias}
            </Button>
          );
        })}
      </div>
    </div>
  );
}
