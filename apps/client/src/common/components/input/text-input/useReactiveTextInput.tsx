import { HotkeyItem, getHotkeyHandler } from '@mantine/hooks';
import { ChangeEvent, KeyboardEvent, RefObject, useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useOnUnmount } from '../../../hooks/useOnUnmount';

interface UseReactiveTextInputReturn {
  value: string;
  onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => void;
  onBlur: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => void;
  onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
}

export default function useReactiveTextInput(
  initialText: string,
  submitCallback: (newValue: string) => void,
  ref: RefObject<HTMLInputElement | HTMLTextAreaElement | null>,
  options?: {
    submitOnEnter?: boolean;
    submitOnCtrlEnter?: boolean;
    submitOnTab?: boolean;
    onCancelUpdate?: () => void;
    onTabCancel?: () => void;
    allowSubmitSameValue?: boolean;
    allowKeyboardNavigation?: boolean;
  },
): UseReactiveTextInputReturn {
  const [text, setText] = useState<string>(initialText);
  // track whether we are submitting via a submit key (eg enter) and avoid submitting again on blur
  const isKeyboardSubmitting = useRef(false);
  // track escape to prevent the subsequent blur from submitting
  const isEscaping = useRef(false);
  // track tab-out to prevent blur from submitting (used by timer cells)
  const isTabbing = useRef(false);
  // track text which was typed and neither submitted nor cancelled
  const isUnsaved = useRef(false);

  useEffect(() => {
    isUnsaved.current = false;
    if (typeof initialText === 'undefined') {
      setText('');
    } else {
      setText(initialText);
    }
  }, [initialText]);

  /**
   * @description Handles Input value change
   * @param {string} newValue
   */
  const handleChange = useCallback(
    (newValue: string) => {
      if (newValue !== text) {
        isUnsaved.current = true;
        setText(newValue);
      }
    },
    [text],
  );

  /**
   * @description Handles submit events
   * @param {string} valueToSubmit
   */
  const handleSubmit = useCallback(
    (valueToSubmit: string) => {
      isUnsaved.current = false;
      // No need to update if it hasn't changed
      const cleanVal = valueToSubmit.trim();
      const isUnchanged = valueToSubmit === initialText || cleanVal === initialText;
      if (isUnchanged && !options?.allowSubmitSameValue) {
        setText(initialText);
        options?.onCancelUpdate?.();
      } else {
        submitCallback(cleanVal);
        if (cleanVal !== valueToSubmit) {
          setText(cleanVal);
        }
      }
    },
    [initialText, options, submitCallback],
  );

  // a row which scrolls out of view takes its field away without a blur
  useOnUnmount(() => {
    if (isUnsaved.current) handleSubmit(text);
  });

  /**
   * @description Leaves the input after a keyboard submit
   * a blur does not need this, focus has already moved where the user wanted it
   */
  const leaveInput = useCallback(() => {
    setTimeout(() => {
      if (options?.allowKeyboardNavigation) {
        ref.current?.parentElement?.focus(); // Focus on parent element to continue keyboard navigation
      } else {
        ref.current?.blur();
      }
    }); // Immediate timeout to ensure text is set before blurring
  }, [options?.allowKeyboardNavigation, ref]);

  /**
   * @description Handles escape events
   * @param {string} valueToSubmit
   */
  const handleEscape = useCallback(() => {
    isEscaping.current = true;
    isUnsaved.current = false;
    // No need to update if it hasn't changed
    setText(initialText);
    // force the text to be the initial value
    if (ref.current) {
      ref.current.value = initialText;
    }
    options?.onCancelUpdate?.();
    // leave at once, a shortcut pressed right after would still go to the field
    ref.current?.blur();
  }, [initialText, options, ref]);

  const keyHandler = useMemo(() => {
    const hotKeys: HotkeyItem[] = [
      [
        'Escape',
        (event) => {
          event.preventDefault();
          handleEscape();
        },
        { preventDefault: true },
      ],
    ];

    if (options?.submitOnEnter) {
      hotKeys.push([
        'Enter',
        () => {
          isKeyboardSubmitting.current = true;
          handleSubmit(text);
          leaveInput();
          // clear flag after blur has been processed
          setTimeout(() => {
            isKeyboardSubmitting.current = false;
          }, 0);
        },
      ]);
    }

    if (options?.submitOnCtrlEnter) {
      hotKeys.push([
        'mod + Enter',
        () => {
          isKeyboardSubmitting.current = true;
          handleSubmit(text);
          leaveInput();
          // clear flag after blur has been processed
          setTimeout(() => {
            isKeyboardSubmitting.current = false;
          }, 0);
        },
      ]);
    }

    const hotKeyHandler = getHotkeyHandler(hotKeys);

    return (event: KeyboardEvent<HTMLElement>) => {
      // allow moving in input field with arrow keys
      if (
        event.key === 'ArrowLeft' ||
        event.key === 'ArrowRight' ||
        event.key === 'ArrowUp' ||
        event.key === 'ArrowDown'
      ) {
        event.stopPropagation();
      }

      // for cells that opt out of tab-submit, track tab-out without preventing navigation
      if (event.key === 'Tab' && options?.submitOnTab === false) {
        isTabbing.current = true;
      }

      hotKeyHandler(event);
    };
  }, [
    handleEscape,
    handleSubmit,
    leaveInput,
    options?.submitOnCtrlEnter,
    options?.submitOnEnter,
    options?.submitOnTab,
    text,
  ]);

  return {
    value: text,
    onChange: (event) => handleChange(event.target.value),
    onBlur: (event) => {
      if (isTabbing.current) {
        isTabbing.current = false;
        isUnsaved.current = false;
        (options?.onTabCancel ?? options?.onCancelUpdate)?.();
        return;
      }
      if (isEscaping.current) {
        isEscaping.current = false;
        return;
      }
      if (!isKeyboardSubmitting.current) {
        handleSubmit(event.target.value);
      }
    },
    onKeyDown: keyHandler,
  };
}
