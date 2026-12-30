import { RundownScopeProvider } from '../../common/context/RundownScopeContext';
import RundownDndArea from './dnd/RundownDndArea';
import RundownExport from './RundownExport';

/** The rundown in its own window */
export default function RundownRoute() {
  return (
    <RundownScopeProvider rundownId={null}>
      <RundownDndArea>
        <RundownExport />
      </RundownDndArea>
    </RundownScopeProvider>
  );
}
