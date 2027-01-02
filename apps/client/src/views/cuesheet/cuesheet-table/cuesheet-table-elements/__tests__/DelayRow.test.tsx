// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act } from 'react';
import { createRoot } from 'react-dom/client';

import { RundownScopeProvider } from '../../../../../common/context/RundownScopeContext';
import { AppMode } from '../../../../../ontimeConfig';
import type { CuesheetColumn } from '../../cuesheetTable.features';
import DelayRow from '../DelayRow';

/** The texts of the cells, the first one is the index */
async function renderCells(columnIds: string[], duration = 600_000) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { enabled: false } } });
  const container = document.createElement('tbody');
  const root = createRoot(container);
  await act(async () =>
    root.render(
      <QueryClientProvider client={queryClient}>
        <RundownScopeProvider rundownId='main'>
          <DelayRow
            entryId='delay'
            duration={duration}
            groupColour={undefined}
            options={{ hideTableSeconds: false, cuesheetMode: AppMode.Run }}
            visibleColumns={columnIds.map((id) => ({ id }) as CuesheetColumn)}
          />
        </RundownScopeProvider>
      </QueryClientProvider>,
    ),
  );
  const cells = Array.from(container.querySelectorAll('td'), (cell) => cell.textContent);
  await act(async () => root.unmount());
  return cells;
}

describe('DelayRow', () => {
  it('keeps one cell for each column, with the value in the start and the label in the title', async () => {
    expect(await renderCells(['title', 'cue', 'timeStart'])).toStrictEqual(['', 'Delay', '', '+10m']);
  });

  it('shows the value beside the label without a start column', async () => {
    expect(await renderCells(['cue', 'title'], -300_000)).toStrictEqual(['', '', 'Delay-5m']);
  });

  it('uses the first column when there is no start or title', async () => {
    expect(await renderCells(['cue', 'note'])).toStrictEqual(['', 'Delay+10m', '']);
  });
});
