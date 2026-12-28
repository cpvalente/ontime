import { type CollisionDetection, closestCenter } from '@dnd-kit/core';

import type { DragData } from './rundownDnd.utils';

/**
 * Finds the rundown under the pointer, and then its row closest to the dragged entry
 * Outside of the rundowns there is none: letting go there, eg: over the playback controls, must not change a rundown
 */
export const rundownCollision: CollisionDetection = (args) => {
  const { droppableContainers, droppableRects, pointerCoordinates } = args;
  if (!pointerCoordinates) return [];

  const { x, y } = pointerCoordinates;
  const side = droppableContainers.find(({ id, data }) => {
    const rect = droppableRects.get(id);
    const isSide = (data.current as DragData | undefined)?.kind !== 'row';
    return isSide && rect && x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
  });
  if (!side) return [];

  const { scopeId } = side.data.current as DragData;
  const rows = droppableContainers.filter(({ data }) => {
    const dragData = data.current as DragData | undefined;
    return dragData?.kind === 'row' && dragData.scopeId === scopeId;
  });
  const collisions = closestCenter({ ...args, droppableContainers: rows });
  return collisions.length > 0 ? collisions : [{ id: side.id, data: { droppableContainer: side, value: 0 } }];
};
