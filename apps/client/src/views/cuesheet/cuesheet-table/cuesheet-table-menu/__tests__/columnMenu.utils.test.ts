import { getColumnMenu, moveColumn } from '../columnMenu.utils';

describe('moveColumn()', () => {
  const order = ['cue', 'title', 'note', 'duration'];

  it('goes past the next column on screen', () => {
    expect(moveColumn(order, order, 'title', 1)).toStrictEqual(['cue', 'note', 'title', 'duration']);
    expect(moveColumn(order, order, 'title', -1)).toStrictEqual(['title', 'cue', 'note', 'duration']);
  });

  it('jumps over hidden columns, else the move would not show', () => {
    const visible = ['cue', 'title', 'duration'];
    expect(moveColumn(order, visible, 'title', 1)).toStrictEqual(['cue', 'note', 'duration', 'title']);
    expect(moveColumn(order, visible, 'duration', -1)).toStrictEqual(['cue', 'duration', 'title', 'note']);
  });

  it('has nowhere to go at the edges', () => {
    expect(moveColumn(order, order, 'cue', -1)).toBeNull();
    expect(moveColumn(order, order, 'duration', 1)).toBeNull();
  });
});

describe('getColumnMenu()', () => {
  it('disables what would change nothing', () => {
    const menu = getColumnMenu('Title', { moveLeft: null, moveRight: vi.fn(), resetWidth: null, hide: vi.fn() });
    const disabled = menu.flatMap((option) => ('disabled' in option && option.disabled ? [option.label] : []));
    expect(disabled).toStrictEqual(['Move left', 'Reset width']);
  });
});
