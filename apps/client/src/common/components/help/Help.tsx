import { PropsWithChildren } from 'react';

import { cx } from '../../utils/styleUtils';
import ExternalLink from '../link/external-link/ExternalLink';

import style from './Help.module.scss';

interface HelpProps {
  className?: string;
  docsUrl?: string;
}

/**
 * A line of help beside what it explains, long explanations belong in the docs
 * For something the user must act on, use Info
 */
export default function Help({ className, docsUrl, children }: PropsWithChildren<HelpProps>) {
  return (
    <div className={cx([style.help, className])}>
      {children}
      {docsUrl && (
        <>
          {' '}
          <ExternalLink href={docsUrl} inline>
            See the docs
          </ExternalLink>
        </>
      )}
    </div>
  );
}
