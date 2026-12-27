import { RefObject, useEffect, useRef } from 'react';

import { useReadIsActiveRundownScope } from '../../../common/context/RundownScopeContext';

/**
 * The first Tab after an entry is selected goes to its title, wherever the selection was made
 * From there Tab follows the page, so the keyboard is never held in the row
 */
export function useTabToTitle(rowRef: RefObject<HTMLElement | null>, isEditing: boolean) {
  const readIsActiveScope = useReadIsActiveRundownScope();
  const isDone = useRef(false);
  const origin = useRef<Element | null>(null);

  // a new selection starts over, the focus may already be in the field which was clicked
  useEffect(() => {
    if (!isEditing) return;
    origin.current = document.activeElement;
    isDone.current = isFieldOf(rowRef.current, document.activeElement);
  }, [isEditing, rowRef]);

  // sends that first Tab to the title, listening on the page as the focus may be anywhere
  useEffect(() => {
    if (!isEditing) return;

    const handleFocus = (event: FocusEvent) => {
      if (isFieldOf(rowRef.current, event.target)) isDone.current = true;
    };

    const handleTab = (event: KeyboardEvent) => {
      if (event.key !== 'Tab' || event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) return;
      if (isDone.current || event.defaultPrevented || !readIsActiveScope()) return;

      // once the user has moved the focus elsewhere, Tab continues from there
      const { target } = event;
      const isUnfocused = target === document.body || target === document.documentElement;
      const isFromSelecting = target === origin.current && !isTextField(target);
      if (!isUnfocused && !isFromSelecting) return;

      const title = rowRef.current?.querySelector<HTMLInputElement>(`[data-field='title'] input`);
      if (!title) return;
      event.preventDefault();
      title.focus();
      // as the browser does when it tabs into a field
      title.select();
    };

    document.addEventListener('focusin', handleFocus);
    document.addEventListener('keydown', handleTab);
    return () => {
      document.removeEventListener('focusin', handleFocus);
      document.removeEventListener('keydown', handleTab);
    };
  }, [isEditing, readIsActiveScope, rowRef]);
}

function isTextField(element: EventTarget | null): boolean {
  return element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement;
}

function isFieldOf(row: HTMLElement | null, element: EventTarget | null): boolean {
  return element instanceof HTMLInputElement && Boolean(row?.contains(element));
}
