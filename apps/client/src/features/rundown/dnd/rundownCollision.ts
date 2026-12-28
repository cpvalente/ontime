import { type CollisionDetection, closestCenter } from '@dnd-kit/core';

export type ListDropData = { scopeId: string; kind: 'list' | 'table' };

/**
 * Finds the rundown at the pointer, and then its row closest to the dragged entry
 * Beside the rundowns the closest one counts, so a drag which strays to the side goes on
 */
export const rundownCollision: CollisionDetection = (args) => {
  const { droppableContainers, droppableRects, pointerCoordinates, collisionRect } = args;
  const x = pointerCoordinates?.x ?? collisionRect.left;

  let closest: (typeof droppableContainers)[number] | null = null;
  let closestDistance = Infinity;
  for (const container of droppableContainers) {
    const rect = droppableRects.get(container.id);
    if (!rect || !container.data.current?.kind) continue;
    const distance = Math.max(rect.left - x, x - rect.right, 0);
    if (distance < closestDistance) {
      closest = container;
      closestDistance = distance;
    }
  }
  if (!closest) return [];

  const { scopeId, kind } = closest.data.current as ListDropData;
  if (kind === 'list') {
    const rows = droppableContainers.filter(({ data }) => data.current?.scopeId === scopeId && !data.current.kind);
    const collisions = closestCenter({ ...args, droppableContainers: rows });
    if (collisions.length > 0) return collisions;
  }
  return [{ id: closest.id, data: { droppableContainer: closest, value: closestDistance } }];
};
