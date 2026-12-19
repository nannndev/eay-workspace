import type { PaneDropZonePlacement } from './workspaceDnd';

export const DROP_OVERLAY_POSITION: Record<PaneDropZonePlacement, string> = {
  center: 'inset-2',
  swap: 'inset-2',
  left: 'inset-y-2 left-2 w-[calc(50%-0.75rem)]',
  right: 'inset-y-2 right-2 w-[calc(50%-0.75rem)]',
  top: 'inset-x-2 top-2 h-[calc(50%-0.75rem)]',
  bottom: 'inset-x-2 bottom-2 h-[calc(50%-0.75rem)]',
};
export const DROP_OVERLAY_LABEL: Record<PaneDropZonePlacement, string> = {
  center: 'Move Here',
  swap: 'Swap',
  left: 'Split Left',
  right: 'Split Right',
  top: 'Split Up',
  bottom: 'Split Down',
};
