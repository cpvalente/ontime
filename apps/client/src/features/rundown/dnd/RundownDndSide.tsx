import { useDroppable } from '@dnd-kit/core';
import type { PropsWithChildren } from 'react';

import { useRundownScope } from '../../../common/context/RundownScopeContext';
import type { SideDragData } from './rundownDnd.utils';

interface RundownDndSideProps extends PropsWithChildren {
  className: string;
  kind: SideDragData['kind'];
}

/**
 * The part of the screen where entries are dropped into this rundown
 * On its own since it renders whenever the drag goes over another row, its children do not
 */
export default function RundownDndSide({ className, kind, children }: RundownDndSideProps) {
  const { scopeId } = useRundownScope();
  const { setNodeRef } = useDroppable({ id: scopeId, data: { kind, scopeId } satisfies SideDragData });

  return (
    <div ref={setNodeRef} className={className}>
      {children}
    </div>
  );
}
