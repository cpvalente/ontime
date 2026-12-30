import CloudWarning from '../../common/components/cloud-warning/CloudWarning';
import CuesheetPage from './CuesheetPage';

export default function ProtectedCuesheet() {
  return (
    <>
      <CloudWarning />
      <CuesheetPage />
    </>
  );
}
