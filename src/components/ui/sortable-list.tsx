import {
  type Announcements,
  closestCenter,
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  type UniqueIdentifier,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical } from 'lucide-react';
import type * as React from 'react';
import { cn } from '@/libs/utils';
import styles from './sortable-list.module.css';

const SCREEN_READER_INSTRUCTIONS = {
  draggable:
    'Drück die Leertaste, um den Eintrag aufzunehmen. Verschieb ihn mit den Pfeiltasten, leg ihn mit der Leertaste ab oder brich mit Escape ab.',
};

/** What the screen reader hears at each step, naming the item by `label` and its place in the list. */
function germanAnnouncements(ids: string[], label: (id: UniqueIdentifier) => string): Announcements {
  const place = (id: UniqueIdentifier | undefined) => `Position ${ids.indexOf(String(id)) + 1} von ${ids.length}`;
  return {
    onDragStart: ({ active }) => `„${label(active.id)}“ aufgenommen, ${place(active.id)}.`,
    onDragOver: ({ active, over }) => (over ? `„${label(active.id)}“ ist jetzt auf ${place(over.id)}.` : undefined),
    onDragEnd: ({ active, over }) => `„${label(active.id)}“ abgelegt auf ${place(over?.id ?? active.id)}.`,
    onDragCancel: ({ active }) => `Sortieren abgebrochen. „${label(active.id)}“ bleibt auf ${place(active.id)}.`,
  };
}

/**
 * A vertical list the user reorders by dragging each item's handle, or with
 * the keyboard (focus the handle, Space, arrows, Space). `onReorder` gets the
 * items in their new order and the one that was moved; `getLabel` names an
 * item to screen readers.
 */
function SortableList<T>({
  items,
  getId,
  getLabel,
  onReorder,
  renderItem,
  className,
}: {
  items: T[];
  getId: (item: T) => string;
  getLabel: (item: T) => string;
  onReorder: (items: T[], moved: T) => void;
  /** Place `handle` where the item should be grabbed. */
  renderItem: (item: T, handle: React.ReactNode) => React.ReactNode;
  className?: string;
}) {
  const sensors = useSensors(useSensor(PointerSensor), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const ids = items.map(getId);
  const labelOf = (id: UniqueIdentifier) => {
    const item = items[ids.indexOf(String(id))];
    return item === undefined ? '' : getLabel(item);
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    const from = ids.indexOf(String(active.id));
    const moved = items[from];
    if (!over || active.id === over.id || moved === undefined) return;
    onReorder(arrayMove(items, from, ids.indexOf(String(over.id))), moved);
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={onDragEnd}
      accessibility={{ announcements: germanAnnouncements(ids, labelOf), screenReaderInstructions: SCREEN_READER_INSTRUCTIONS }}
    >
      <SortableContext
        items={ids}
        strategy={verticalListSortingStrategy}
      >
        <ul className={cn(styles.list, className)}>
          {items.map((item) => (
            <SortableRow
              key={getId(item)}
              id={getId(item)}
            >
              {(handle) => renderItem(item, handle)}
            </SortableRow>
          ))}
        </ul>
      </SortableContext>
    </DndContext>
  );
}

function SortableRow({ id, children }: { id: string; children: (handle: React.ReactNode) => React.ReactNode }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id });
  const handle = (
    <button
      type="button"
      ref={setActivatorNodeRef}
      className={styles.handle}
      aria-label="Ziehen zum Sortieren"
      {...attributes}
      {...listeners}
    >
      <GripVertical />
    </button>
  );
  return (
    <li
      ref={setNodeRef}
      className={styles.row}
      data-dragging={isDragging || undefined}
      style={{ transform: CSS.Transform.toString(transform), transition }}
    >
      {children(handle)}
    </li>
  );
}

export { SortableList };
