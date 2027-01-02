import CloudWarning from '../../common/components/cloud-warning/CloudWarning';
import { RundownScopeProvider } from '../../common/context/RundownScopeContext';
import Operator from './Operator';

export default function OperatorExport() {
  return (
    <>
      <CloudWarning />
      <RundownScopeProvider rundownId={null}>
        <Operator />
      </RundownScopeProvider>
    </>
  );
}
