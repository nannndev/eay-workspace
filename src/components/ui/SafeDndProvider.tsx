import React, { useContext } from 'react';
import { DndContext, DndProvider } from 'react-dnd';
import { HTML5Backend } from 'react-dnd-html5-backend';

/**
 * Provides an HTML5 react-dnd context only if one is not already mounted above.
 * Prevents "Cannot have two HTML5 backends at the same time" when components
 * are rendered both inside App and standalone in unit tests.
 */
export const SafeDndProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const existing = useContext(DndContext);
  if (existing?.dragDropManager) {
    return <>{children}</>;
  }
  return <DndProvider backend={HTML5Backend}>{children}</DndProvider>;
};
