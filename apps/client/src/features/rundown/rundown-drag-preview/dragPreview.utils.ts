import type { Modifier } from '@dnd-kit/core';

/** Rows are as wide as their list and are taken by either end, the preview is not and has to stay at the pointer */
const atPointer: Modifier = ({ activatorEvent, draggingNodeRect, transform }) => {
  if (!(activatorEvent instanceof MouseEvent) || !draggingNodeRect) return transform;
  return { ...transform, x: transform.x + activatorEvent.clientX - draggingNodeRect.left - 16 };
};

export const previewModifiers = [atPointer];
