import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import SuperscriptTime from './SuperscriptTime';

const render = (time: string) => renderToStaticMarkup(createElement(SuperscriptTime, { time }));

it.each([
  ['10:55:07 AM', '10:55'],
  ['4:55:07 PM', '4:55'],
])('makes the seconds of %s smaller at any hour', (time, mainTime) => {
  expect(render(time)).toContain(`${mainTime}<span class="subscript">:07</span>`);
});

it.each(['10:55', '4:55 PM', '-1:05:07'])('leaves %s without a subscript', (time) => {
  expect(render(time)).not.toContain('subscript');
});
