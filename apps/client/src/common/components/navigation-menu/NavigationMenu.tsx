import { Dialog } from '@base-ui/react/dialog';
import { useDisclosure, useFullscreenDocument } from '@mantine/hooks';
import { OntimeView } from 'ontime-types';
import { memo, PropsWithChildren, useRef } from 'react';
import { IoArrowBack, IoClose, IoExpand, IoLockClosedOutline, IoPencilOutline, IoSwapVertical } from 'react-icons/io5';
import { LuCoffee } from 'react-icons/lu';
import { matchPath, useLocation, useMatch } from 'react-router';

import { dashboardUrl, isLocalhost, supportsFullscreen } from '../../../externals';
import { canUseWakeLock, useKeepAwakeOptions } from '../../../features/keep-awake/useWakeLock';
import { navigatorConstants } from '../../../viewerConfig';
import { presetComponents, viewComponents } from '../../../views/viewComponents';
import useUrlPresets from '../../hooks-query/useUrlPresets';
import { useIsSmallScreen } from '../../hooks/useIsSmallScreen';
import { useClientStore } from '../../stores/clientStore';
import { useViewOptionsStore } from '../../stores/viewOptions';
import { parseUrlPresetAlias } from '../../utils/urlPresets';
import IconButton from '../buttons/IconButton';
import { RenameClientModal } from '../client-modal/RenameClientModal';
import Eyebrow from '../eyebrow/Eyebrow';
import ClientLink from './client-link/ClientLink';
import EditorNavigation from './editor-navigation/EditorNavigation';
import NavigationMenuItem from './navigation-menu-item/NavigationMenuItem';
import NavigationMenuToggle from './navigation-menu-item/NavigationMenuToggle';
import OtherAddresses from './other-addresses/OtherAddresses';

import style from './NavigationMenu.module.scss';

interface NavigationMenuProps {
  isOpen: boolean;
  onClose: () => void;
}

export default memo(NavigationMenu);
function NavigationMenu({ isOpen, onClose }: NavigationMenuProps) {
  const id = useClientStore((store) => store.id);
  const name = useClientStore((store) => store.name);
  const isSmallScreen = useIsSmallScreen();

  const [isRenameOpen, handlers] = useDisclosure(false);
  const { fullscreen, toggle } = useFullscreenDocument();
  const { mirror, toggleMirror } = useViewOptionsStore();
  const { keepAwake, toggleKeepAwake } = useKeepAwakeOptions();
  const location = useLocation();
  // matchPath tolerates the trailing slash a direct load leaves in the URL
  const isCurrent = (path: string) => matchPath(path, location.pathname) !== null;
  // keyboard focus opens on the close button, so a repeated Enter never follows a link out of the app
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  return (
    <Dialog.Root
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className={style.backdrop} />
        <RenameClientModal id={id} name={name} isOpen={isRenameOpen} onClose={handlers.close} />
        <Dialog.Popup className={style.drawer} initialFocus={closeButtonRef}>
          <div className={style.header}>
            <div className={style.headerText}>
              <Dialog.Title className={style.title}>Ontime</Dialog.Title>
              {name && <span className={style.clientName}>{name}</span>}
            </div>
            <IconButton
              ref={closeButtonRef}
              variant='subtle-white'
              size='large'
              aria-label='Close menu'
              onClick={onClose}
            >
              <IoClose />
            </IconButton>
          </div>
          {dashboardUrl && (
            <a href={dashboardUrl} className={style.cloudLink}>
              <IoArrowBack />
              <span className={style.cloudLinkLabel}>Back to dashboard</span>
              <span className={style.cloudLinkTag}>Ontime Cloud</span>
            </a>
          )}
          <div className={style.body}>
            <MenuGroup label='This screen'>
              {supportsFullscreen && (
                <NavigationMenuToggle checked={fullscreen} icon={<IoExpand />} label='Fullscreen' onToggle={toggle} />
              )}
              <NavigationMenuToggle
                checked={mirror}
                icon={<IoSwapVertical />}
                label='Flip screen'
                onToggle={() => toggleMirror()}
              />
              {canUseWakeLock && (
                <NavigationMenuToggle
                  checked={keepAwake}
                  icon={<LuCoffee />}
                  label='Keep awake'
                  onToggle={toggleKeepAwake}
                />
              )}
              <NavigationMenuItem onClick={handlers.open}>
                <IoPencilOutline />
                Rename client
              </NavigationMenuItem>
            </MenuGroup>

            <MenuGroup label='Ontime app'>
              <EditorNavigation />
              <ClientLink
                to='cuesheet'
                current={isCurrent('/cuesheet')}
                onPrepare={viewComponents[OntimeView.Cuesheet].preload}
                postAction={isSmallScreen ? onClose : undefined}
              >
                <IoLockClosedOutline />
                Cuesheet
              </ClientLink>
              <ClientLink
                to='op'
                current={isCurrent('/op')}
                onPrepare={viewComponents[OntimeView.Operator].preload}
                postAction={isSmallScreen ? onClose : undefined}
              >
                <IoLockClosedOutline />
                Operator
              </ClientLink>
            </MenuGroup>

            <MenuGroup label='Views'>
              {navigatorConstants.map((route) => (
                <ClientLink
                  key={route.url}
                  to={route.url}
                  current={isCurrent(`/${route.url}`)}
                  onPrepare={viewComponents[route.url].preload}
                  postAction={isSmallScreen ? onClose : undefined}
                >
                  {route.label}
                </ClientLink>
              ))}
            </MenuGroup>

            <PresetNavigation isSmallScreen={isSmallScreen} onClose={onClose} />
          </div>

          {isLocalhost && <OtherAddresses currentLocation={location.pathname} />}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function MenuGroup({ label, children }: PropsWithChildren<{ label: string }>) {
  return (
    <div className={style.group}>
      <div className={style.groupLabel}>
        <Eyebrow>{label}</Eyebrow>
      </div>
      {children}
    </div>
  );
}

function PresetNavigation({ isSmallScreen, onClose }: { isSmallScreen: boolean; onClose: () => void }) {
  const alias = parseUrlPresetAlias(useMatch('/preset/:alias')?.params.alias);
  const { data: urlPresets } = useUrlPresets();
  const navPresets = urlPresets.filter((preset) => preset.enabled && preset.displayInNav);

  if (navPresets.length === 0) return null;

  return (
    <MenuGroup label='Presets'>
      {navPresets.map((preset) => (
        <ClientLink
          key={preset.alias}
          to={`preset/${preset.alias}`}
          current={alias === preset.alias}
          onPrepare={presetComponents[preset.target]?.preload}
          postAction={isSmallScreen ? onClose : undefined}
        >
          {preset.alias}
        </ClientLink>
      ))}
    </MenuGroup>
  );
}
