import { PropsWithChildren } from 'react';

import Button from '../buttons/Button';
import { reloadInterface } from './errorBoundary.utils';

import style from './ErrorMessage.module.scss';

interface ErrorMessageProps {
  onReport?: () => void;
}

/** Takes the place of what failed, which can be a whole view or a small panel */
export default function ErrorMessage({ onReport, children }: PropsWithChildren<ErrorMessageProps>) {
  return (
    <div className={style.container} data-testid='error-container'>
      <span role='alert' className={style.text}>
        {children}
      </span>
      <div className={style.actions}>
        <Button size='small' variant='subtle-white' onClick={reloadInterface}>
          Reload
        </Button>
        {onReport && (
          <Button size='small' variant='ghosted-white' onClick={onReport}>
            Report
          </Button>
        )}
      </div>
    </div>
  );
}
