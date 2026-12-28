// @ts-expect-error no types from library
import autosize from 'autosize/dist/autosize';
import { RefObject, useEffect } from 'react';

import Textarea, { type TextareaProps } from '../textarea/Textarea';

interface AutoTextAreaProps extends TextareaProps {
  inputref: RefObject<HTMLTextAreaElement | null>;
}

/** Where the browser can size the field itself, a list can mount many of them without measuring each one */
const canSizeToContent = typeof CSS !== 'undefined' && CSS.supports?.('field-sizing', 'content');

/**
 * A textarea that automatically resizes based on its content
 */
export function AutoTextarea({ value, inputref, style, ...textAreaProps }: AutoTextAreaProps) {
  // when the value changes, we use the ref to reapply autosize
  useEffect(() => {
    if (canSizeToContent) return;

    const node = inputref.current;
    autosize(inputref.current);

    return () => {
      autosize.destroy(node);
    };
  }, [inputref, value]);

  return <Textarea ref={inputref} value={value} style={{ ...style, fieldSizing: 'content' }} {...textAreaProps} />;
}
