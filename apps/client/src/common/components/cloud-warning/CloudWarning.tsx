import useCloudWarning from '../../hooks-query/useCloudWarning';

import style from './CloudWarning.module.scss';

export default function CloudWarning() {
  const cloudWarning = useCloudWarning();

  if (!cloudWarning) {
    return null;
  }

  return (
    <div className={style.warning} role='status'>
      {cloudWarning}
    </div>
  );
}
