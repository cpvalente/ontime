import { OntimeView, URLPreset } from 'ontime-types';

import ConnectionIndicator from '../common/components/connection-indicator/ConnectionIndicator';
import ProtectRoute from '../common/components/protect-route/ProtectRoute';
import { useWindowTitle } from '../common/hooks/useWindowTitle';
import { parseUrlPresetPath } from '../common/utils/urlPresets';
import { viewLabels } from '../viewerConfig';
import { LoadableView, loadableView } from './common/loadable-view/loadableView';
import Loader from './common/loader/Loader';
import EditorShell from './editor/EditorShell';

/** The only place which asks for the PIN of these views, before they load */
function protectedView(view: OntimeView, View: LoadableView): LoadableView {
  function Protected() {
    // also for the PIN page, which does not know the view
    useWindowTitle(viewLabels[view]);

    return (
      <ProtectRoute permission={view === OntimeView.Editor ? 'editor' : 'operator'}>
        <View />
      </ProtectRoute>
    );
  }
  return Object.assign(Protected, { preload: View.preload });
}

/** The component of each view, shared by the router and by the navigation menu, which preloads them */
export const viewComponents: Record<OntimeView, LoadableView> = {
  [OntimeView.Editor]: protectedView(
    OntimeView.Editor,
    loadableView(() => import('./editor/ProtectedEditor'), { fallback: <EditorShell />, fallbackFirst: true }),
  ),
  [OntimeView.Cuesheet]: protectedView(
    OntimeView.Cuesheet,
    loadableView(() => import('./cuesheet/ProtectedCuesheet'), {
      // the header of the cuesheet has the indicator, the other views have it outside
      fallback: (
        <>
          <ConnectionIndicator />
          <Loader />
        </>
      ),
    }),
  ),
  [OntimeView.Operator]: protectedView(
    OntimeView.Operator,
    loadableView(() => import('../features/operator/OperatorExport')),
  ),
  [OntimeView.Timer]: loadableView(() => import('./timer/Timer')),
  [OntimeView.Backstage]: loadableView(() => import('./backstage/Backstage')),
  [OntimeView.Timeline]: loadableView(() => import('./timeline/TimelinePage')),
  [OntimeView.StudioClock]: loadableView(() => import('./studio/Studio')),
  [OntimeView.Countdown]: loadableView(() => import('./countdown/Countdown')),
  [OntimeView.ProjectInfo]: loadableView(() => import('./project-info/ProjectInfo')),
  [OntimeView.Teleprompter]: loadableView(() => import('./teleprompter/Teleprompter')),
};

/** The panels of the editor which have their own route, a phone gets these instead of the editor */
export const panelComponents = {
  rundown: loadableView(() => import('../features/rundown/RundownRoute')),
  timercontrol: loadableView(() => import('../features/control/playback/TimerControlExport')),
  messagecontrol: loadableView(() => import('../features/control/message/MessageControlExport')),
};

const { [OntimeView.Editor]: _editor, ...presettable } = viewComponents;

/** The views a preset can open: all but the editor. Undefined for a custom view or an unknown target */
export const presetComponents: Partial<Record<URLPreset['target'], LoadableView>> = presettable;

/** Loads the code for a path or the alias of a preset, resolves also if it fails or there is nothing to load */
export async function preloadPath(path: string, presets: URLPreset[]) {
  const { path: name } = parseUrlPresetPath(path);
  const target = presets.find((preset) => preset.enabled && preset.alias === name)?.target ?? name;
  const components: Partial<Record<string, LoadableView>> = { ...viewComponents, ...panelComponents };
  await components[target]?.preload();
}
