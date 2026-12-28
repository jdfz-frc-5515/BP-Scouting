import {
  DndContext,
  DragOverlay,
  PointerSensor,
  TouchSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useMutation, useQuery } from "convex/react";
import { ArrowLeft } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router";
import { toast } from "sonner";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { TEAM_NUMBER } from "@/config/gameConfig";
import { useI18n } from "@/lib/i18n";
import { useActiveEvent } from "@/lib/useActiveEvent";
import { cn } from "@/lib/utils";

const COLUMNS = [
  { id: "t1", label: { en: "Tier 1", zh: "第一梯队" } },
  { id: "t2", label: { en: "Tier 2", zh: "第二梯队" } },
  { id: "t3", label: { en: "Tier 3", zh: "第三梯队" } },
  { id: "dnp", label: { en: "Do Not Pick", zh: "不选 (DNP)" } },
  { id: "unc", label: { en: "Uncategorized", zh: "未分类" } },
] as const;

type ColumnId = (typeof COLUMNS)[number]["id"];
type Columns = Record<ColumnId, number[]>;

type TeamInfo = {
  nickname: string;
  pitScouted: boolean;
  avgPts: number | null;
  epaTotal: number | null;
  avgDriver: number | null;
};

function fmtMetric(v: number | null | undefined): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return "—";
  return Number.isInteger(v) ? String(v) : v.toFixed(1);
}

function TeamCard({
  teamNumber,
  info,
  disabled,
  overlay,
  pitLabel,
}: {
  teamNumber: number;
  info: TeamInfo | undefined;
  disabled: boolean;
  overlay?: boolean;
  pitLabel: string;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: teamNumber, disabled });
  const is5515 = teamNumber === TEAM_NUMBER;
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      {...attributes}
      {...listeners}
      className={cn(
        "rounded-lg border bg-card p-2.5 text-sm shadow-xs",
        !disabled && "cursor-grab touch-none active:cursor-grabbing",
        isDragging && !overlay && "opacity-40",
        overlay && "shadow-lg",
        is5515 && "border-bp-gold ring-1 ring-bp-gold/60",
      )}
    >
      <div className="flex items-center justify-between gap-1">
        <span className="font-bold tabular-nums">{teamNumber}</span>
        {info?.pitScouted && (
          <Badge variant="outline" className="h-5 px-1.5 text-[10px]">
            {pitLabel}
          </Badge>
        )}
      </div>
      <p className="truncate text-xs text-muted-foreground">
        {info?.nickname ?? ""}
      </p>
      <p className="text-xs text-muted-foreground tabular-nums">
        pts {fmtMetric(info?.avgPts)} · epa {fmtMetric(info?.epaTotal)} · drv{" "}
        {fmtMetric(info?.avgDriver)}
      </p>
    </div>
  );
}

function Column({
  id,
  label,
  teamNumbers,
  teamInfo,
  disabled,
  pitLabel,
}: {
  id: ColumnId;
  label: string;
  teamNumbers: number[];
  teamInfo: Map<number, TeamInfo>;
  disabled: boolean;
  pitLabel: string;
}) {
  const { setNodeRef, isOver } = useDroppable({ id });
  return (
    <div
      ref={setNodeRef}
      className={cn(
        "flex min-h-40 w-56 shrink-0 flex-col gap-1.5 rounded-xl border bg-muted/30 p-2",
        isOver && "ring-2 ring-ring",
      )}
    >
      <div className="flex items-center justify-between px-1">
        <span className="text-sm font-semibold">{label}</span>
        <Badge variant="secondary" className="tabular-nums">
          {teamNumbers.length}
        </Badge>
      </div>
      <SortableContext items={teamNumbers} strategy={verticalListSortingStrategy}>
        <div className="flex flex-1 flex-col gap-1.5">
          {teamNumbers.map((n) => (
            <TeamCard
              key={n}
              teamNumber={n}
              info={teamInfo.get(n)}
              disabled={disabled}
              pitLabel={pitLabel}
            />
          ))}
        </div>
      </SortableContext>
    </div>
  );
}

function findColumnIn(cols: Columns, id: number | string): ColumnId | null {
  if (typeof id === "string" && COLUMNS.some((c) => c.id === id)) {
    return id as ColumnId;
  }
  const num = Number(id);
  for (const c of COLUMNS) {
    if (cols[c.id].includes(num)) return c.id;
  }
  return null;
}

export function PickListBoard() {
  const { tr, localize } = useI18n();
  const { listId } = useParams();
  const event = useActiveEvent();
  const me = useQuery(api.users.currentUser);
  const list = useQuery(
    api.picklists.getList,
    listId ? { listId: listId as Id<"pickLists"> } : "skip",
  );
  const teams = useQuery(
    api.teams.listWithStats,
    event ? { eventId: event._id } : "skip",
  );
  const updateTiers = useMutation(api.picklists.updateTiers);

  const [columns, setColumns] = useState<Columns | null>(null);
  const columnsRef = useRef<Columns | null>(null);
  const [activeTeam, setActiveTeam] = useState<number | null>(null);
  const dragging = useRef(false);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 200, tolerance: 8 },
    }),
  );

  const teamInfo = useMemo(() => {
    const map = new Map<number, TeamInfo>();
    for (const t of teams ?? []) {
      map.set(t.number, {
        nickname: t.nickname,
        pitScouted: t.pitScouted,
        avgPts: t.stats.totalPts?.avg ?? null,
        epaTotal: t.epaTotal ?? null,
        avgDriver: t.stats.avgDriverRating,
      });
    }
    return map;
  }, [teams]);

  // Sync server doc + team list into local board state (skip while dragging).
  useEffect(() => {
    if (!list || !teams || dragging.current) return;
    const categorized = new Set([
      ...list.t1,
      ...list.t2,
      ...list.t3,
      ...list.dnp,
    ]);
    const next: Columns = {
      t1: list.t1,
      t2: list.t2,
      t3: list.t3,
      dnp: list.dnp,
      unc: teams.map((t) => t.number).filter((n) => !categorized.has(n)),
    };
    columnsRef.current = next;
    setColumns(next);
  }, [list, teams]);

  if (list === null) {
    return (
      <div className="space-y-3">
        <p className="text-muted-foreground">
          {tr("Pick list not found.", "未找到该选队榜。")}
        </p>
        <Button
          nativeButton={false}
          variant="outline"
          size="sm"
          render={<Link to="/picklists" />}
        >
          {tr("Back to pick lists", "返回选队榜")}
        </Button>
      </div>
    );
  }
  if (!list || !teams || !columns) return <Skeleton className="h-60 w-full" />;

  const canEdit = list.isPrimary
    ? me?.role === "admin"
    : me?._id === list.ownerId;
  const pitLabel = tr("pit ✓", "已采");

  const onDragStart = (e: DragStartEvent) => {
    if (!canEdit) return;
    dragging.current = true;
    setActiveTeam(Number(e.active.id));
  };

  const onDragOver = (e: DragOverEvent) => {
    const { active, over } = e;
    const current = columnsRef.current;
    if (!canEdit || !over || !current) return;
    const from = findColumnIn(current, active.id);
    const to = findColumnIn(current, over.id);
    if (!from || !to || from === to) return;

    const team = Number(active.id);
    const fromItems = current[from].filter((n) => n !== team);
    const overIndex =
      typeof over.id === "number"
        ? current[to].indexOf(over.id)
        : current[to].length;
    const toItems = [...current[to]];
    toItems.splice(overIndex < 0 ? toItems.length : overIndex, 0, team);
    const next: Columns = { ...current, [from]: fromItems, [to]: toItems };
    columnsRef.current = next;
    setColumns(next);
  };

  const onDragEnd = (e: DragEndEvent) => {
    const { active, over } = e;
    setActiveTeam(null);
    dragging.current = false;
    const current = columnsRef.current;
    if (!canEdit || !over || !current) return;
    const col = findColumnIn(current, active.id);
    if (!col) return;

    const team = Number(active.id);
    const items = [...current[col]];
    const oldIndex = items.indexOf(team);
    const newIndex = typeof over.id === "number" ? items.indexOf(over.id) : -1;
    if (oldIndex >= 0 && newIndex >= 0 && oldIndex !== newIndex) {
      items.splice(oldIndex, 1);
      items.splice(newIndex, 0, team);
    }
    const next: Columns = { ...current, [col]: items };
    columnsRef.current = next;
    setColumns(next);

    // Call mutation outside setColumns updater to avoid double-fires in StrictMode.
    void updateTiers({
      listId: list._id,
      t1: next.t1,
      t2: next.t2,
      t3: next.t3,
      dnp: next.dnp,
    }).catch((err: unknown) => {
      toast.error(
        err instanceof Error ? err.message : tr("Save failed", "保存失败"),
      );
    });
  };

  return (
    <div className="space-y-3">
      <div className="space-y-2">
        <Button
          nativeButton={false}
          variant="ghost"
          size="sm"
          className="gap-1 px-2"
          render={<Link to="/picklists" />}
        >
          <ArrowLeft className="size-4" />
          {tr("Pick lists", "选队榜")}
        </Button>
        <div>
          <h1 className="flex items-center gap-2 text-lg font-bold">
            {list.name}
            {list.isPrimary && <Badge>{tr("Primary", "主榜单")}</Badge>}
          </h1>
          <p className="text-sm text-muted-foreground">
            {canEdit
              ? tr(
                  "Drag teams between tiers. Order inside a tier is your ranking.",
                  "拖动队伍调整梯队，梯队内顺序即为排名。",
                )
              : tr("Read-only view.", "只读视图。")}
          </p>
        </div>
      </div>

      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={onDragStart}
        onDragOver={onDragOver}
        onDragEnd={onDragEnd}
      >
        <div className="flex gap-3 overflow-x-auto pb-4">
          {COLUMNS.map((c) => (
            <Column
              key={c.id}
              id={c.id}
              label={localize(c.label)}
              teamNumbers={columns[c.id]}
              teamInfo={teamInfo}
              disabled={!canEdit}
              pitLabel={pitLabel}
            />
          ))}
        </div>
        <DragOverlay>
          {activeTeam !== null && (
            <TeamCard
              teamNumber={activeTeam}
              info={teamInfo.get(activeTeam)}
              disabled
              overlay
              pitLabel={pitLabel}
            />
          )}
        </DragOverlay>
      </DndContext>
    </div>
  );
}
