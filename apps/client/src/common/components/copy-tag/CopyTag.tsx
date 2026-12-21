import { PropsWithChildren } from 'react';
import { IoCheckmark, IoCopy } from 'react-icons/io5';

import { useCopiedFlag } from '../../hooks/useCopiedFlag';
import { copyToClipboard } from '../../utils/copyToClipboard';
import { cx } from '../../utils/styleUtils';
import Button from '../buttons/Button';
import IconButton from '../buttons/IconButton';

import style from './CopyTag.module.scss';

interface CopyTagProps {
  copyValue: string;
  disabled?: boolean;
  onClick?: () => void;
  size?: 'small' | 'medium' | 'large';
}

export default function CopyTag({
  copyValue,
  disabled,
  size = 'medium',
  children,
  onClick,
}: PropsWithChildren<CopyTagProps>) {
  const { copied, flagCopied } = useCopiedFlag();

  const handleClick = async () => {
    try {
      if (!(await copyToClipboard(copyValue))) return;
      flagCopied();
    } catch {
      // ignore errors
    }
  };

  return (
    <div className={style.copytag}>
      {onClick !== undefined ? (
        <Button className={style.action} size={size} onClick={onClick} disabled={disabled}>
          {children}
        </Button>
      ) : (
        <div className={cx([style.label, style[size]])}>{children}</div>
      )}
      <IconButton className={style.copy} variant='primary' size={size} onClick={handleClick} disabled={disabled}>
        {copied ? <IoCheckmark /> : <IoCopy />}
      </IconButton>
    </div>
  );
}
