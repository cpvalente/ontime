import { getRundownParamValue } from '../../../common/utils/urlPresets';
import { FOLLOW_LOADED_RUNDOWN_ID, resolveSelectedRundownId } from '../useCuesheetRundownSelection';

describe('resolveSelectedRundownId()', () => {
  const picked = getRundownParamValue('project-a', 'day-2');

  it('opens the rundown in the address', () => {
    expect(resolveSelectedRundownId(picked, 'project-a', ['day-1', 'day-2'])).toBe('day-2');
  });

  it('follows the loaded rundown when the one in the address was deleted', () => {
    expect(resolveSelectedRundownId(picked, 'project-a', ['day-1'])).toBe(FOLLOW_LOADED_RUNDOWN_ID);
  });

  it('follows the loaded rundown when another project has one with the same id', () => {
    expect(resolveSelectedRundownId(picked, 'project-b', ['day-1', 'day-2'])).toBe(FOLLOW_LOADED_RUNDOWN_ID);
  });

  it.each([
    ['project', '', ['day-1', 'day-2']],
    ['list of rundowns', 'project-a', []],
  ])('opens the rundown in the address while the %s is not known', (_, projectId, rundownIds) => {
    expect(resolveSelectedRundownId(picked, projectId, rundownIds)).toBe('day-2');
  });
});
