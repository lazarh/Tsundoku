"use client";

import {
  DndContext,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Link, useRouter } from "@/i18n/navigation";
import {
  assignBookToSlot,
  removeBookFromSlot,
  reorderSlots,
} from "@/lib/actions/series";

type SlotBook = { id: string; title: string };
export type SlotData = { id: string; position: number; book: SlotBook | null };
type BookOption = { id: string; title: string };

function SlotRow({
  slot,
  displayPosition,
  seriesId,
  availableBooks,
}: {
  slot: SlotData;
  displayPosition: number;
  seriesId: string;
  availableBooks: BookOption[];
}) {
  const t = useTranslations("series");
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: slot.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const smallSelect =
    "rounded-md border border-border bg-background px-2 py-1.5 text-xs outline-none focus:border-primary";

  return (
    <li
      ref={setNodeRef}
      style={style}
      data-testid="series-slot"
      data-filled={slot.book ? "true" : "false"}
      className={`flex flex-wrap items-center gap-2 px-3 py-2 ${
        isDragging ? "bg-muted" : ""
      }`}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        aria-label={t("dragToReorder")}
        className="cursor-grab touch-none text-muted-foreground active:cursor-grabbing"
      >
        <GripVertical className="h-4 w-4" />
      </button>

      <span className="w-7 text-center text-xs font-medium text-muted-foreground">
        {displayPosition}
      </span>

      {slot.book ? (
        <>
          <Link
            href={`/catalogue/${slot.book.id}`}
            className="min-w-0 flex-1 truncate text-sm font-medium hover:underline"
          >
            {slot.book.title}
          </Link>
          <form action={removeBookFromSlot}>
            <input type="hidden" name="seriesId" value={seriesId} />
            <input type="hidden" name="slotId" value={slot.id} />
            <button
              type="submit"
              className="rounded-md border border-border px-2 py-1.5 text-xs text-muted-foreground hover:bg-muted"
            >
              {t("remove")}
            </button>
          </form>
        </>
      ) : (
        <>
          <span className="min-w-0 flex-1 text-sm text-muted-foreground">
            {t("emptySlot")}
          </span>
          {availableBooks.length > 0 && (
            <form
              action={assignBookToSlot}
              className="flex max-w-full items-center gap-1"
            >
              <input type="hidden" name="seriesId" value={seriesId} />
              <input type="hidden" name="slotId" value={slot.id} />
              <select
                name="bookId"
                required
                defaultValue=""
                aria-label={t("selectBook")}
                className={`${smallSelect} max-w-44`}
              >
                <option value="" disabled>
                  {t("selectBook")}
                </option>
                {availableBooks.map((book) => (
                  <option key={book.id} value={book.id}>
                    {book.title}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-md bg-primary px-2 py-1.5 text-xs font-medium text-primary-foreground"
              >
                <Plus className="h-3.5 w-3.5" />
                {t("addBook")}
              </button>
            </form>
          )}
        </>
      )}
    </li>
  );
}

export function SeriesSlots({
  seriesId,
  slots,
  availableBooks,
}: {
  seriesId: string;
  slots: SlotData[];
  availableBooks: BookOption[];
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [order, setOrder] = useState<string[] | null>(null);

  const serverOrder = slots.map((slot) => slot.id);
  const orderIsValid =
    order !== null &&
    order.length === serverOrder.length &&
    serverOrder.every((id) => order.includes(id));
  const currentOrder = orderIsValid ? order : serverOrder;

  const slotById = new Map(slots.map((slot) => [slot.id, slot]));
  const orderedSlots = currentOrder
    .map((id) => slotById.get(id))
    .filter((slot): slot is SlotData => Boolean(slot));

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
  );

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = currentOrder.indexOf(String(active.id));
    const newIndex = currentOrder.indexOf(String(over.id));
    if (oldIndex < 0 || newIndex < 0) return;

    const next = arrayMove(currentOrder, oldIndex, newIndex);
    setOrder(next);

    startTransition(async () => {
      await reorderSlots({ seriesId, slotIds: next });
      router.refresh();
    });
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={handleDragEnd}
    >
      <SortableContext items={currentOrder} strategy={verticalListSortingStrategy}>
        <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
          {orderedSlots.map((slot, index) => (
            <SlotRow
              key={slot.id}
              slot={slot}
              displayPosition={index + 1}
              seriesId={seriesId}
              availableBooks={availableBooks}
            />
          ))}
        </ul>
      </SortableContext>
    </DndContext>
  );
}
