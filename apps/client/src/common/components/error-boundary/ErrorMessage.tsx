import { PropsWithChildren } from 'react';

import Button from '../buttons/Button';
import { reloadInterface } from './errorBoundary.utils';

import style from './ErrorMessage.module.scss';

/** Takes the place of what failed, which can be a whole view or a small panel */
export default function ErrorMessage({ children }: PropsWithChildren) {
  return (
    <div className={style.container} data-testid='error-container'>
      <span role='alert' className={style.text}>
        {children}
      </span>
      <Button size='small' variant='subtle-white' onClick={reloadInterface}>
        Reload
      </Button>
    </div>
  );
}
