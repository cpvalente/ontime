import type { Modifier } from '@dnd-kit/core';

/** The plus of a clone belongs beside the pointer, wherever on its handle the row was taken */
const atPointer: Modifier = ({ activatorEvent, draggingNodeRect, transform }) => {
  if (!(activatorEvent instanceof MouseEvent) || !draggingNodeRect) return transform;
  return { ...transform, x: transform.x + activatorEvent.clientX - draggingNodeRect.left - 16 };
};

export const previewModifiers = [atPointer];
