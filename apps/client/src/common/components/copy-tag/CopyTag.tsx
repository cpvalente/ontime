import { PropsWithChildren } from 'react';
import { IoCheckmark, IoCopyOutline } from 'react-icons/io5';

import { useCopiedFlag } from '../../hooks/useCopiedFlag';
import { copyToClipboard } from '../../utils/copyToClipboard';
import Button from '../buttons/Button';
import IconButton from '../buttons/IconButton';

import style from './CopyTag.module.scss';

interface CopyTagProps {
  copyValue: string;
  label: string;
  disabled?: boolean;
  onClick?: () => void;
  size?: 'small' | 'medium' | 'large';
}

export default function CopyTag({
  copyValue,
  label,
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
        <Button className={style.action} variant='ghosted' size={size} onClick={onClick} disabled={disabled}>
          {children}
        </Button>
      ) : (
        <span className={style.label}>{children}</span>
      )}
      <IconButton
        className={style.copy}
        variant='ghosted-white'
        size={size}
        aria-label={copied ? 'Copied' : `Copy ${label}`}
        onClick={handleClick}
        disabled={disabled}
      >
        {copied ? <IoCheckmark /> : <IoCopyOutline />}
      </IconButton>
    </div>
  );
}
