import { useState } from 'react';
import { IoAdd } from 'react-icons/io5';

import { restoreDemoView } from '../../../../common/api/customViews';
import { maybeAxiosError } from '../../../../common/api/utils';
import Button from '../../../../common/components/buttons/Button';
import Help from '../../../../common/components/help/Help';
import AppLink from '../../../../common/components/link/app-link/AppLink';
import useCustomViews from '../../../../common/hooks-query/useCustomViews';
import * as Panel from '../../panel-utils/PanelUtils';
import CustomViewForm from './CustomViewForm';
import { customViewsDocs } from './customViews.utils';
import CustomViewsList from './CustomViewsList';

export default function CustomViews() {
  const { data, refetch, status } = useCustomViews();
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const hasDemoView = data.views.some((view) => view.slug === 'demo');

  const handleUploadComplete = async () => {
    setIsUploadOpen(false);
    await refetch();
  };

  const handleRestoreDemo = async () => {
    try {
      setActionError(null);
      await restoreDemoView();
      await refetch();
    } catch (error) {
      setActionError(maybeAxiosError(error));
    }
  };

  return (
    <Panel.Section>
      <Panel.Card>
        {isUploadOpen && (
          <CustomViewForm
            takenSlugs={data.views.map((view) => view.slug)}
            onComplete={handleUploadComplete}
            onRefresh={refetch}
            onClose={() => setIsUploadOpen(false)}
          />
        )}
        <Panel.SubHeader>
          Custom views
          <Panel.InlineElements>
            <Button variant='ghosted-white' onClick={handleRestoreDemo} disabled={hasDemoView}>
              Restore demo
            </Button>
            <Button variant='subtle-white' onClick={() => setIsUploadOpen(true)}>
              New <IoAdd />
            </Button>
          </Panel.InlineElements>
        </Panel.SubHeader>
        <Help docsUrl={customViewsDocs}>
          Your own HTML pages, served at <strong>/external/&lt;name&gt;/</strong>. To add one to the menu, create a{' '}
          <AppLink search='settings=sharing__presets'>URL preset</AppLink> for it.
        </Help>

        <Panel.Section>
          <Panel.Loader isLoading={status === 'pending'} />

          {actionError && <Panel.Error>{actionError}</Panel.Error>}

          <CustomViewsList
            views={data.views}
            onOpenUpload={() => setIsUploadOpen(true)}
            onMutate={() => refetch()}
            onError={setActionError}
          />
        </Panel.Section>
      </Panel.Card>
    </Panel.Section>
  );
}
