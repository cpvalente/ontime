import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { getProjectData } from '../../../api-data/project-data/projectData.dao.js';
import { defaultDemoHtml } from '../../../bundle/bundledDemoHtml.js';
import { getLoadedProjectPaths, loadDemoProject } from '../project.service.js';

const bundle = vi.hoisted(() => ({ missing: false }));

// the bundled file is not where the setup module looks for it when the tests run from src
const bundledLogo = fileURLToPath(new URL('../../../user/logo/ontime-logo.png', import.meta.url));
vi.mock('../../../setup/index.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../setup/index.js')>();
  const { fileURLToPath } = await import('node:url');
  const logo = fileURLToPath(new URL('../../../user/logo/ontime-logo.png', import.meta.url));
  return {
    ...actual,
    srcFiles: {
      ...actual.srcFiles,
      get logo() {
        return bundle.missing ? `${logo}.missing` : logo;
      },
    },
  };
});

describe('loadDemoProject()', () => {
  it('shows the Ontime logo from the assets of the demo project', async () => {
    await loadDemoProject();

    const { assets, folder } = getLoadedProjectPaths()!;
    expect(getProjectData().logo).toBe('ontime-logo.png');
    expect(readFileSync(join(assets, 'ontime-logo.png'))).toEqual(readFileSync(bundledLogo));
    expect(folder).toBe(join(assets, '..'));
  });

  it('keeps the demo view in the views of the demo project', async () => {
    await loadDemoProject();

    const { views, folder } = getLoadedProjectPaths()!;
    expect(views).toBe(join(folder, 'views'));
    expect(readFileSync(join(views, 'demo', 'index.html'), 'utf-8')).toBe(defaultDemoHtml);
  });

  it('starts a demo without a logo when the build does not have the bundled file', async () => {
    bundle.missing = true;
    onTestFinished(() => {
      bundle.missing = false;
    });

    await loadDemoProject();

    expect(getProjectData().logo).toBeNull();
    expect(existsSync(join(getLoadedProjectPaths()!.assets, 'ontime-logo.png'))).toBe(false);
  });
});
