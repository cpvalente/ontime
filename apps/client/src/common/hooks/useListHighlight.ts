import { MaybeString } from 'ontime-types';
import { KeyboardEvent, RefObject, useEffect, useRef, useState } from 'react';

interface ListHighlight<Row extends HTMLElement> {
  highlightedId: MaybeString;
  /** goes on the highlighted row, which is kept in view */
  highlightedRef: RefObject<Row | null>;
  /** called when the pointer moves. A list which scrolls under it also sends enter and over */
  highlight: (id: string) => void;
  /** arrows move the highlight, Enter chooses it */
  handleKeyDown: (event: KeyboardEvent) => void;
}

/**
 * The row which Enter chooses in a list searched from an input
 * It is tracked by id so that it survives the list changing under it, and falls back to the first item
 */
export function useListHighlight<Item extends { id: string }, Row extends HTMLElement>(
  items: Item[],
  onChoose: (item: Item) => void,
): ListHighlight<Row> {
  const [selectedId, setSelectedId] = useState<MaybeString>(null);
  const highlightedRef = useRef<Row>(null);

  const index = Math.max(
    0,
    items.findIndex((item) => item.id === selectedId),
  );
  const highlightedId = items.at(index)?.id ?? null;

  /** keep the highlighted row in view while moving with the keyboard */
  useEffect(() => {
    highlightedRef.current?.scrollIntoView({ block: 'nearest' });
  }, [highlightedId]);

  const handleKeyDown = (event: KeyboardEvent) => {
    // while composing, eg: Japanese, these keys belong to the word being typed
    if (items.length === 0 || event.nativeEvent.isComposing) return;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setSelectedId(items[(index + 1) % items.length].id);
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      setSelectedId(items[(index - 1 + items.length) % items.length].id);
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      event.stopPropagation();
      onChoose(items[index]);
    }
  };

  return { highlightedId, highlightedRef, highlight: setSelectedId, handleKeyDown };
}
