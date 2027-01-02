import { useSessionStorage } from '@mantine/hooks';
import { URLPreset } from 'ontime-types';
import { useEffect, useMemo } from 'react';

import { sessionScope } from '../../externals';
import { AppMode, sessionKeys } from '../../ontimeConfig';
import { getCuesheetPermissionsPolicy } from './cuesheet.policies';
import { useCuesheetPermissions } from './useTablePermissions';

export function useApplyCuesheetPolicy(preset: URLPreset | undefined): {
  cuesheetMode: AppMode;
  setCuesheetMode: (mode: AppMode) => void;
} {
  const setPermissions = useCuesheetPermissions((state) => state.setPermissions);
  const canShareInSession = sessionScope === 'rw';
  const permissions = useMemo(
    () => getCuesheetPermissionsPolicy(preset, canShareInSession),
    [preset, canShareInSession],
  );

  const [storedCuesheetMode, setStoredCuesheetMode] = useSessionStorage({
    key: preset ? `${preset.alias}${sessionKeys.cuesheetMode}` : sessionKeys.cuesheetMode,
    defaultValue: preset ? AppMode.Run : AppMode.Edit,
    // the table would mount in Edit, and miss the scroll to the live event
    getInitialValueInEffect: false,
  });

  const cuesheetMode = permissions.canChangeMode ? storedCuesheetMode : AppMode.Run;

  // Keep the shared permissions store aligned with the active preset policy.
  useEffect(() => {
    setPermissions(permissions);
  }, [permissions, setPermissions]);

  return { cuesheetMode, setCuesheetMode: setStoredCuesheetMode };
}
