import { expect, test } from '../fixtures/override';

test('a project exports to one file, which imports as the same project', async ({ page }, testInfo) => {
  await page.goto('editor?settings=project__list');
  // the welcome dialog only shows when the server just started
  const closeWelcome = page.getByRole('button', { name: 'Close welcome screen' });
  await closeWelcome.click({ timeout: 1000 }).catch(() => {});

  const loadedProject = page.getByRole('row').filter({ hasText: 'Loaded' });
  await loadedProject.getByRole('button').click();
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('menuitem', { name: 'Export project' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/\.ontime$/);
  const exported = testInfo.outputPath('exported.ontime');
  await download.saveAs(exported);

  // other specs leave numbered projects behind, so the names are compared without their number
  const name = download.suggestedFilename().replace(/( \(\d+\))?\.ontime$/, '');
  const sameName = page.getByRole('row').filter({ hasText: name });
  const countBefore = await sameName.count();
  const loadedBefore = await loadedProject.innerText();

  const fileChooserPromise = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import project', exact: true }).click();
  await (await fileChooserPromise).setFiles(exported);

  // the project it came from is still here, so the imported one is numbered
  await expect(sameName).toHaveCount(countBefore + 1);
  await expect(loadedProject).not.toHaveText(loadedBefore, { useInnerText: true });
  await expect(loadedProject).toContainText(name);
  await expect(loadedProject).toContainText(/\(\d+\)/);
});
