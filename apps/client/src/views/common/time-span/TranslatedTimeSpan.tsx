import TimeSpan from '../../../common/components/time-span/TimeSpan';
import { useTranslation } from '../../../translation/TranslationProvider';

interface TranslatedTimeSpanProps {
  text: string;
  label?: 'timeline.until' | 'timeline.left';
}

export default function TranslatedTimeSpan({ text, label }: TranslatedTimeSpanProps) {
  const { getLocalizedString } = useTranslation();

  return (
    <TimeSpan
      text={text}
      template={label && getLocalizedString(label)}
      minuteUnit={getLocalizedString('common.minutes')}
    />
  );
}
