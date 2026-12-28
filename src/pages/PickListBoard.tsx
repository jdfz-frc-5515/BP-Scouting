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
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { TEAM_NUMBER } from "@/config/gameConfig";
import { useI18n } from "@/lib/i18n";
import { useActiveEvent } from "@/lib/useActiveEvent";
import { cn } from "@/lib/utils";

const COLUMNS = [
  {
    id: "t1",
    label: { en: "Tier 1", zh: "第一梯队" },
    tint: "bg-primary/[0.04]",
    rule: "border-b-primary",
  },
  {
    id: "t2",
    label: { en: "Tier 2", zh: "第二梯队" },
    tint: "bg-secondary/65",
    rule: "border-b-foreground/25",
  },
  {
    id: "t3",
    label: { en: "Tier 3", zh: "第三梯队" },
    tint: "bg-secondary/35",
    rule: "border-b-border",
  },
  {
    id: "dnp",
    label: { en: "Do Not Pick", zh: "不选 (DNP)" },
    tint: "bg-destructive/[0.04]",
    rule: "border-b-destructive/60",
  },
  {
    id: "unc",
    label: { en: "Uncategorized", zh: "未分类" },
    tint: "bg-muted/35",
    rule: "border-b-border",
  },
] as const;

type ColumnId = (typeof COLUMNS)[number]["id"];
type Columns = Record<ColumnId, number[]>;

type TeamInfo = {
  nickname: string;
  pitScouted: boolean;
  avgPts: number | null;
  epaTotal: number | null;
  avgDriver: number | null;
  climbRate: number | null;
};

function fmtMetric(v: number | null | undefined): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return "-";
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
        "rounded-lg border border-border bg-card p-3 transition-[border-color,box-shadow,opacity] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]",
        !disabled &&
          "cursor-grab touch-none hover:border-primary/45 active:cursor-grabbing",
        isDragging && !overlay && "opacity-40",
        overlay && "shadow-lg",
        is5515 && "border-l-[3px] border-l-bp-gold",
      )}
    >
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-display text-[15px] font-bold text-foreground tabular-nums">
          {teamNumber}
        </span>
        {info?.pitScouted && (
          <span className="text-[13px] font-medium text-emerald-700 dark:text-emerald-400">
            {pitLabel}
          </span>
        )}
      </div>
      <p className="truncate text-[13px] text-muted-foreground">
        {info?.nickname ?? ""}
      </p>
      <p className="mt-1 text-[13px] text-muted-foreground tabular-nums">
        pts {fmtMetric(info?.avgPts)} · epa {fmtMetric(info?.epaTotal)} · drv{" "}
        {fmtMetric(info?.avgDriver)} · clm{" "}
        {info?.climbRate != null ? `${Math.round(info.climbRate * 100)}%` : "-"}
      </p>
    </div>
  );
}

function Column({
  id,
  label,
  tint,
  rule,
  teamNumbers,
  teamInfo,
  disabled,
  pitLabel,
}: {
  id: ColumnId;
  label: string;
  tint: string;
  rule: string;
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
        "flex min-h-48 flex-col gap-2 rounded-xl border border-border p-2.5 transition-[border-color,background-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]",
        tint,
        isOver && "border-primary bg-primary/[0.07]",
      )}
    >
      <div
        className={cn(
          "flex items-baseline justify-between border-b-2 px-1 pb-2",
          rule,
        )}
      >
        <span className="text-[15px] font-semibold text-foreground">
          {label}
        </span>
        <span className="text-[13px] font-medium text-muted-foreground tabular-nums">
          {teamNumbers.length}
        </span>
      </div>
      <SortableContext
        items={teamNumbers}
        strategy={verticalListSortingStrategy}
      >
        <div className="flex flex-1 flex-col gap-2">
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
        climbRate: t.stats.climbSuccessRate,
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
      <div className="space-y-4">
        <p className="text-[15px] text-muted-foreground">
          {tr("Pick list not found.", "未找到该选队榜。")}
        </p>
        <Button
          nativeButton={false}
          variant="outline"
          className="h-9 px-3 text-[13px]"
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
  const pitLabel = tr("Pit done", "已采");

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
    <div className="space-y-6">
      <header className="space-y-3">
        <Link
          to="/picklists"
          className="inline-flex items-center gap-1.5 text-[13px] font-medium text-muted-foreground transition-[color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          {tr("Pick lists", "选队榜")}
        </Link>
        <div>
          <h1 className="font-display text-[clamp(1.75rem,3vw,2.25rem)] leading-[1.1] font-bold tracking-[-0.03em] text-foreground">
            {list.name}
          </h1>
          <p className="mt-1.5 text-[13px] text-muted-foreground">
            {list.isPrimary && (
              <span className="font-semibold text-primary">
                {tr("Primary list", "主榜单")}
                {", "}
              </span>
            )}
            {canEdit
              ? tr(
                  "drag teams between tiers. Order inside a tier is your ranking.",
                  "拖动队伍调整梯队，梯队内顺序即为排名。",
                )
              : tr("read-only view.", "只读视图。")}
          </p>
        </div>
      </header>

      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={onDragStart}
        onDragOver={onDragOver}
        onDragEnd={onDragEnd}
      >
        <div className="overflow-x-auto pb-4">
          <div className="grid min-w-[70rem] grid-cols-5 gap-3 lg:min-w-0">
            {COLUMNS.map((c) => (
              <Column
                key={c.id}
                id={c.id}
                label={localize(c.label)}
                tint={c.tint}
                rule={c.rule}
                teamNumbers={columns[c.id]}
                teamInfo={teamInfo}
                disabled={!canEdit}
                pitLabel={pitLabel}
              />
            ))}
          </div>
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
