import { Link } from 'react-router';

import { getIsNavigationLocked } from '../../../externals';
import ViewMessage from '../view-message/ViewMessage';

import linkStyle from '../../../common/components/link/app-link/AppLink.module.scss';

const alternateViews = [
  { label: 'Timer', to: '/timer' },
  { label: 'Backstage', to: '/backstage' },
  { label: 'Countdown', to: '/countdown' },
];

export default function NotFound() {
  const canNavigate = !getIsNavigationLocked();

  return (
    <ViewMessage
      title='Page not found'
      description={
        canNavigate
          ? 'You might find what you need in another view.'
          : 'This shared link is unavailable. Ask the link owner for a new link.'
      }
    >
      {canNavigate &&
        alternateViews.map((view) => (
          <Link key={view.to} to={view.to} className={linkStyle.link}>
            {view.label}
          </Link>
        ))}
    </ViewMessage>
  );
}
