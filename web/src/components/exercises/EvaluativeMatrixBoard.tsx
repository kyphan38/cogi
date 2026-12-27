"use client";

import { useMemo, useState } from "react";
import {
  DndContext,
  type DragEndEvent,
  PointerSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { cn } from "@/lib/utils";
import type { EvaluativeMatrixOption, EvaluativeQuadrant } from "@/lib/types/exercise";

const QUADRANTS: EvaluativeQuadrant[] = [
  "top-left",
  "top-right",
  "bottom-left",
  "bottom-right",
];

const DROP_IDS: Record<EvaluativeQuadrant, string> = {
  "top-left": "matrix-drop-top-left",
  "top-right": "matrix-drop-top-right",
  "bottom-left": "matrix-drop-bottom-left",
  "bottom-right": "matrix-drop-bottom-right",
};

const PALETTE_ID = "matrix-drop-palette";

function OptionCard({
  option,
  selected,
  onSelect,
}: {
  option: EvaluativeMatrixOption;
  selected: boolean;
  onSelect: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: `matrix-card-${option.id}`,
    data: { optionId: option.id },
  });
  const style = transform
    ? {
        transform: `translate3d(${transform.x}px, ${transform.y}px, 0)`,
        zIndex: isDragging ? 10 : undefined,
      }
    : undefined;

  return (
    <button
      type="button"
      ref={setNodeRef}
      style={style}
      {...listeners}
      {...attributes}
      aria-pressed={selected}
      onClick={(e) => {
        e.stopPropagation();
        onSelect();
      }}
      className={cn(
        "w-full rounded-md border bg-card p-2 text-left text-meta transition-colors",
        selected ? "border-foreground bg-muted" : "border-border hover:bg-muted/50",
        isDragging && "opacity-80 ring-2 ring-primary",
      )}
    >
      <p className="font-medium text-foreground">{option.title}</p>
      <p className={cn("text-muted-foreground mt-1", !selected && "line-clamp-2")}>
        {option.description}
      </p>
    </button>
  );
}

function QuadrantDrop({
  q,
  axisX,
  axisY,
  placing,
  onPlace,
  children,
}: {
  q: EvaluativeQuadrant;
  axisX: { lowLabel: string; highLabel: string };
  axisY: { lowLabel: string; highLabel: string };
  placing: boolean;
  onPlace: () => void;
  children: React.ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: DROP_IDS[q] });
  const corner =
    q === "top-left"
      ? `${axisY.highLabel} / ${axisX.lowLabel}`
      : q === "top-right"
        ? `${axisY.highLabel} / ${axisX.highLabel}`
        : q === "bottom-left"
          ? `${axisY.lowLabel} / ${axisX.lowLabel}`
          : `${axisY.lowLabel} / ${axisX.highLabel}`;

  return (
    <div
      ref={setNodeRef}
      onClick={placing ? onPlace : undefined}
      className={cn(
        "flex min-h-[120px] flex-col gap-2 rounded-lg border-2 border-dashed p-2 transition-colors",
        isOver
          ? "border-primary bg-primary/5"
          : placing
            ? "cursor-pointer border-foreground/50 hover:bg-muted/40"
            : "border-muted-foreground/30",
      )}
    >
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-muted-foreground text-label font-medium uppercase tracking-wide">
          {corner}
        </p>
        {placing ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onPlace();
            }}
            aria-label={`Place in ${corner}`}
            className="shrink-0 text-label font-medium text-foreground hover:text-muted-foreground"
          >
            Place here
          </button>
        ) : null}
      </div>
      <div className="flex flex-col gap-2">{children}</div>
    </div>
  );
}

function PaletteDrop({
  placing,
  onPlace,
  children,
}: {
  placing: boolean;
  onPlace: () => void;
  children: React.ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: PALETTE_ID });
  return (
    <div
      ref={setNodeRef}
      onClick={placing ? onPlace : undefined}
      className={cn(
        "min-h-[72px] rounded-lg border-2 border-dashed p-3 transition-colors",
        isOver
          ? "border-primary bg-muted/40"
          : placing
            ? "cursor-pointer border-foreground/40"
            : "border-muted-foreground/25",
      )}
    >
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <p className="text-muted-foreground text-meta">
          Options - drag into a quadrant (or tap, then tap a quadrant)
        </p>
        {placing ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onPlace();
            }}
            aria-label="Move back to options palette"
            className="shrink-0 text-meta font-medium text-foreground hover:text-muted-foreground"
          >
            Move here
          </button>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

export interface EvaluativeMatrixBoardProps {
  axisX: { label: string; lowLabel: string; highLabel: string };
  axisY: { label: string; lowLabel: string; highLabel: string };
  options: EvaluativeMatrixOption[];
  placements: Partial<Record<string, EvaluativeQuadrant>>;
  onPlacementsChange: (next: Partial<Record<string, EvaluativeQuadrant>>) => void;
}

export function EvaluativeMatrixBoard({
  axisX,
  axisY,
  options,
  placements,
  onPlacementsChange,
}: EvaluativeMatrixBoardProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selectedOption = selectedId ? options.find((o) => o.id === selectedId) ?? null : null;

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 5 } }),
  );

  const byQuadrant = useMemo(() => {
    const m: Record<EvaluativeQuadrant, EvaluativeMatrixOption[]> = {
      "top-left": [],
      "top-right": [],
      "bottom-left": [],
      "bottom-right": [],
    };
    const palette: EvaluativeMatrixOption[] = [];
    for (const o of options) {
      const p = placements[o.id];
      if (p && QUADRANTS.includes(p)) m[p].push(o);
      else palette.push(o);
    }
    return { m, palette };
  }, [options, placements]);

  const placeIn = (optId: string, q: EvaluativeQuadrant | null) => {
    const next = { ...placements };
    if (q === null) delete next[optId];
    else next[optId] = q;
    onPlacementsChange(next);
  };

  const onDragEnd = (e: DragEndEvent) => {
    const optId = e.active.data.current?.optionId as string | undefined;
    if (!optId) return;
    const overId = e.over?.id?.toString();
    if (!overId) return;
    if (overId === PALETTE_ID) {
      placeIn(optId, null);
      setSelectedId(null);
      return;
    }
    const entry = Object.entries(DROP_IDS).find(([, v]) => v === overId);
    if (entry) {
      placeIn(optId, entry[0] as EvaluativeQuadrant);
      setSelectedId(null);
    }
  };

  return (
    <DndContext sensors={sensors} onDragEnd={onDragEnd}>
      <div className="space-y-4">
        {selectedOption ? (
          <div className="flex flex-wrap items-baseline justify-between gap-2 text-meta">
            <p className="text-foreground">
              Placing <span className="font-medium">{selectedOption.title}</span>: tap a quadrant
            </p>
            <button
              type="button"
              className="text-muted-foreground hover:text-foreground active:text-foreground"
              onClick={() => setSelectedId(null)}
            >
              Cancel
            </button>
          </div>
        ) : null}
        <div className="text-center text-meta">
          <span className="text-muted-foreground">{axisX.label}: </span>
          <span className="font-medium">{axisX.lowLabel}</span>
          <span className="text-muted-foreground"> → </span>
          <span className="font-medium">{axisX.highLabel}</span>
        </div>
        <div className="grid grid-cols-[auto_1fr] gap-2">
          <div className="flex items-center justify-end pr-2">
            <div
              className="text-muted-foreground max-w-[4.5rem] text-right text-label leading-tight"
              style={{ writingMode: "vertical-rl", transform: "rotate(180deg)" }}
            >
              {axisY.label}: {axisY.lowLabel} → {axisY.highLabel}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {(["top-left", "top-right", "bottom-left", "bottom-right"] as const).map((q) => (
              <QuadrantDrop
                key={q}
                q={q}
                axisX={axisX}
                axisY={axisY}
                placing={selectedOption != null}
                onPlace={() => {
                  if (!selectedOption) return;
                  placeIn(selectedOption.id, q);
                  setSelectedId(null);
                }}
              >
                {byQuadrant.m[q].map((o) => (
                  <OptionCard
                    key={o.id}
                    option={o}
                    selected={selectedId === o.id}
                    onSelect={() => setSelectedId((cur) => (cur === o.id ? null : o.id))}
                  />
                ))}
              </QuadrantDrop>
            ))}
          </div>
        </div>
        <PaletteDrop
          placing={selectedOption != null}
          onPlace={() => {
            if (!selectedOption) return;
            placeIn(selectedOption.id, null);
            setSelectedId(null);
          }}
        >
          {byQuadrant.palette.map((o) => (
            <div key={o.id} className="w-[140px] shrink-0">
              <OptionCard
                option={o}
                selected={selectedId === o.id}
                onSelect={() => setSelectedId((cur) => (cur === o.id ? null : o.id))}
              />
            </div>
          ))}
        </PaletteDrop>
      </div>
    </DndContext>
  );
}
