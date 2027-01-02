import { IoLockClosedOutline } from 'react-icons/io5';
import { matchPath, useLocation } from 'react-router';

import { panelComponents, viewComponents } from '../../../../views/viewComponents';
import { useIsSmallDevice } from '../../../hooks/useIsSmallDevice';
import { useNavigateToView } from '../../../hooks/useNavigateToView';
import NavigationMenuItem from '../navigation-menu-item/NavigationMenuItem';

const editorItems = [{ view: 'editor', label: 'Editor', component: viewComponents.editor }];

/** the editor does not fit a small device, which gets its panels instead */
const panelItems = [
  { view: 'timercontrol', label: 'Timer controls', component: panelComponents.timercontrol },
  { view: 'messagecontrol', label: 'Message controls', component: panelComponents.messagecontrol },
  { view: 'rundown', label: 'Rundown', component: panelComponents.rundown },
];

export default function EditorNavigation() {
  const navigateToView = useNavigateToView();
  const { pathname } = useLocation();
  const isSmallDevice = useIsSmallDevice();

  return (isSmallDevice ? panelItems : editorItems).map(({ view, label, component }) => (
    <NavigationMenuItem
      key={view}
      active={matchPath(`/${view}`, pathname) !== null}
      onClick={() => navigateToView(view)}
      onPrepare={component.preload}
    >
      <IoLockClosedOutline />
      {label}
    </NavigationMenuItem>
  ));
}
