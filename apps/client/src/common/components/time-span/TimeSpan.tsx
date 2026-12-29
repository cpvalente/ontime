import { Fragment } from 'react';

import './TimeSpan.scss';

interface TimeSpanProps {
  text: string;
  template?: string;
  minuteUnit?: string;
}

export default function TimeSpan({ text, template = '{time}', minuteUnit = 'm' }: TimeSpanProps) {
  const [before, after] = template.split('{time}');

  return (
    <span className='time-span'>
      {before && <span className='time-span__word'>{before}</span>}
      {text.split(' ').map((part, index) => {
        const [, digits, unit] = part.match(/^(\d+)(\D+)$/) ?? [];
        return (
          <Fragment key={index}>
            {index > 0 && ' '}
            {digits ?? part}
            {unit && <span className='time-span__unit'>{unit === 'm' ? minuteUnit : unit}</span>}
          </Fragment>
        );
      })}
      {after && <span className='time-span__word'>{after}</span>}
    </span>
  );
}
