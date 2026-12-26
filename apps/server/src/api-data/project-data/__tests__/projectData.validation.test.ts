import { projectDataSchema } from '../projectData.validation.js';

const accepts = (data: unknown) => projectDataSchema.safeParse(data).success;

describe('projectDataSchema', () => {
  it.each(['abc.png', '', null])('accepts the logo %j', (logo) => {
    expect(accepts({ logo })).toBe(true);
  });

  it.each(['../../x.png', 'a/b.png', '..\\x.png', '.hidden', '..', 5])('refuses the logo %j', (logo) => {
    expect(accepts({ logo })).toBe(false);
  });

  it('keeps only the project fields which are sent', () => {
    expect(projectDataSchema.parse({ title: ' Show ', other: 1 })).toStrictEqual({ title: 'Show' });
  });

  it('fills in the url of custom data, which needs a title and a value', () => {
    expect(projectDataSchema.parse({ custom: [{ title: 'a', value: 'b' }] })).toStrictEqual({
      custom: [{ title: 'a', value: 'b', url: '' }],
    });
    expect(accepts({ custom: [{ title: '', value: 'b' }] })).toBe(false);
    expect(accepts({ custom: [{ title: 'a' }] })).toBe(false);
  });
});
