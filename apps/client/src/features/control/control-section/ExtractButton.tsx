import { IoArrowUp } from 'react-icons/io5';

import IconButton from '../../../common/components/buttons/IconButton';
import { handleLinks } from '../../../common/utils/linkUtils';

import style from './ExtractButton.module.scss';

interface ExtractButtonProps {
  /** what opens in the new window, eg: messages */
  subject: string;
  location: string;
}

export default function ExtractButton({ subject, location }: ExtractButtonProps) {
  const label = `Open ${subject} in a new window`;

  return (
    <IconButton
      size='small'
      variant='ghosted-white'
      aria-label={label}
      title={label}
      onClick={(event) => handleLinks(location, event)}
    >
      <IoArrowUp className={style.arrow} />
    </IconButton>
  );
}
