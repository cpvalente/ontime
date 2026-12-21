import {
  FOLLOW_LOADED_RUNDOWN_ID,
  getCuesheetRundownStorageKey,
  resolveSelectedRundownId,
} from '../useCuesheetRundownSelection';

describe('useCuesheetRundownSelection helpers', () => {
  it('builds a project-scoped storage key', () => {
    expect(getCuesheetRundownStorageKey('http://localhost:4001', 'a0a0a0a0-0000-4000-8000-000000000001')).toBe(
      'cuesheet-selected-rundown:http://localhost:4001:a0a0a0a0-0000-4000-8000-000000000001',
    );
  });

  it('falls back to the follow loaded rundown when the stored selection is missing', () => {
    expect(resolveSelectedRundownId('missing', new Set(['loaded', 'other']))).toBe(FOLLOW_LOADED_RUNDOWN_ID);
  });

  it('keeps the stored selection when it still exists in the current project', () => {
    expect(resolveSelectedRundownId('other', new Set(['loaded', 'other']))).toBe('other');
  });
});
