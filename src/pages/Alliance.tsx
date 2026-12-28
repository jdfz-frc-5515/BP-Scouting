import { useMutation, useQuery } from "convex/react";
import { RotateCcw, Trophy, X } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { api } from "../../convex/_generated/api";
import { PartnerRankerPanel } from "@/components/alliance/PartnerRankerPanel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TEAM_NUMBER } from "@/config/gameConfig";
import { useI18n } from "@/lib/i18n";
import { useActiveEvent } from "@/lib/useActiveEvent";
import { cn } from "@/lib/utils";

type SlotKey = "captain" | "pick1" | "pick2" | "backup";

type AllianceRow = {
  seed: number;
  captain?: number;
  pick1?: number;
  pick2?: number;
  backup?: number;
};

const SLOTS: { key: SlotKey; en: string; zh: string }[] = [
  { key: "captain", en: "Captain", zh: "队长" },
  { key: "pick1", en: "Pick 1", zh: "一选" },
  { key: "pick2", en: "Pick 2", zh: "二选" },
  { key: "backup", en: "Backup", zh: "替补" },
];

// Standard FRC serpentine selection sequence: C 1→8, P1 1→8, P2 8→1, Backup 1→8.
const PICK_ORDER: { seed: number; slot: SlotKey }[] = [
  ...Array.from({ length: 8 }, (_, i) => ({ seed: i + 1, slot: "captain" as SlotKey })),
  ...Array.from({ length: 8 }, (_, i) => ({ seed: i + 1, slot: "pick1" as SlotKey })),
  ...Array.from({ length: 8 }, (_, i) => ({ seed: 8 - i, slot: "pick2" as SlotKey })),
  ...Array.from({ length: 8 }, (_, i) => ({ seed: i + 1, slot: "backup" as SlotKey })),
];

function findNextOpenSlot(
  alliances: readonly AllianceRow[],
  currentSeed: number,
  currentSlot: SlotKey,
  justAssignedSeed: number,
  justAssignedSlot: SlotKey,
): { seed: number; slot: SlotKey } | null {
  const bySeed = new Map(alliances.map((a) => [a.seed, a]));
  const startIdx = PICK_ORDER.findIndex(
    (s) => s.seed === currentSeed && s.slot === currentSlot,
  );
  if (startIdx < 0) return null;
  for (let offset = 1; offset <= PICK_ORDER.length; offset++) {
    const candidate = PICK_ORDER[(startIdx + offset) % PICK_ORDER.length];
    if (candidate.seed === justAssignedSeed && candidate.slot === justAssignedSlot) {
      continue;
    }
    const row = bySeed.get(candidate.seed);
    if (!row || row[candidate.slot] === undefined) return candidate;
  }
  return null;
}

export function Alliance() {
  const { tr } = useI18n();
  const event = useActiveEvent();
  const me = useQuery(api.users.currentUser);
  const state = useQuery(
    api.alliance.getState,
    event ? { eventId: event._id } : "skip",
  );
  const teams = useQuery(
    api.teams.listWithStats,
    event ? { eventId: event._id } : "skip",
  );

  const initState = useMutation(api.alliance.initState);
  const assignSlot = useMutation(api.alliance.assignSlot);
  const toggleDeclined = useMutation(api.alliance.toggleDeclined);
  const setCursor = useMutation(api.alliance.setCursor);
  const resetState = useMutation(api.alliance.resetState);

  const [mobileTab, setMobileTab] = useState<"board" | "ranker">("board");
  const [selectedCaptain, setSelectedCaptain] = useState<number>(TEAM_NUMBER);
  const [busyTeam, setBusyTeam] = useState<number | null>(null);
  const [resetOpen, setResetOpen] = useState(false);
  const [declinePickerVal, setDeclinePickerVal] = useState<string>("");
  const [assignPickerVal, setAssignPickerVal] = useState<string>("");

  const isAdmin = me?.role === "admin";

  const teamMap = useMemo(() => {
    const map = new Map<number, string>();
    for (const t of teams ?? []) map.set(t.number, t.nickname);
    return map;
  }, [teams]);

  const pickedTeams = useMemo(() => {
    const set = new Set<number>();
    for (const row of state?.alliances ?? []) {
      for (const { key } of SLOTS) {
        const val = row[key];
        if (val !== undefined) set.add(val);
      }
    }
    return set;
  }, [state]);

  const excludedTeamNumbers = useMemo(() => {
    const set = new Set<number>(pickedTeams);
    for (const d of state?.declined ?? []) set.add(d);
    return [...set];
  }, [pickedTeams, state]);

  const availableTeams = useMemo(
    () =>
      (teams ?? []).filter(
        (t) => !pickedTeams.has(t.number) && !(state?.declined ?? []).includes(t.number),
      ),
    [teams, pickedTeams, state],
  );

  const slotLabel = (slot: SlotKey) => {
    const found = SLOTS.find((s) => s.key === slot);
    return found ? tr(found.en, found.zh) : slot;
  };

  if (event === null) {
    return (
      <p className="text-muted-foreground">
        {tr("No active event.", "当前无激活赛事。")}
      </p>
    );
  }
  if (
    event === undefined ||
    state === undefined ||
    teams === undefined
  ) {
    return <Skeleton className="h-80 w-full" />;
  }

  if (state === null) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Trophy className="size-5 text-bp-gold" />
            {tr("Alliance Selection", "联盟选拔")}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {isAdmin ? (
            <>
              <p className="text-sm text-muted-foreground">
                {tr(
                  "Start the live-synced 8-alliance selection board for all scouts and drive team leads.",
                  "启动实时同步的八联盟选拔看板，所有侦察员与策略组成员均可查看。",
                )}
              </p>
              <Button
                onClick={async () => {
                  try {
                    await initState({ eventId: event._id });
                    toast.success(
                      tr("Alliance selection started", "已开启联盟选拔看板"),
                    );
                  } catch (err) {
                    toast.error(
                      err instanceof Error
                        ? err.message
                        : tr("Failed to start", "启动失败"),
                    );
                  }
                }}
              >
                {tr("Start Alliance Selection", "开始联盟选拔")}
              </Button>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              {tr(
                "Waiting for an admin to start the live alliance selection board.",
                "正在等待管理员开启实时联盟选拔看板。",
              )}
            </p>
          )}
        </CardContent>
      </Card>
    );
  }

  const activeSlotLabel = `${tr("Alliance", "联盟")} #${state.activeSeed} · ${slotLabel(state.round)}`;

  let status5515: { text: string; tone: string } = {
    text: tr("5515 is still available", "5515 仍可被选择"),
    tone: "bg-bp-blue/15 text-bp-blue border-bp-blue/30",
  };
  for (const row of state.alliances) {
    if (row.captain === TEAM_NUMBER) {
      status5515 = {
        text: tr(
          `5515 is Captain · Alliance #${row.seed}`,
          `5515 为第 #${row.seed} 联盟队长`,
        ),
        tone: "bg-bp-gold text-bp-navy border-bp-gold",
      };
      break;
    }
    const pickedSlot = (["pick1", "pick2", "backup"] as const).find(
      (k) => row[k] === TEAM_NUMBER,
    );
    if (pickedSlot) {
      status5515 = {
        text: tr(
          `5515 on Alliance #${row.seed} (${slotLabel(pickedSlot)})`,
          `5515 加入第 #${row.seed} 联盟 (${slotLabel(pickedSlot)})`,
        ),
        tone: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
      };
      break;
    }
  }
  if (state.declined.includes(TEAM_NUMBER)) {
    status5515 = {
      text: tr("5515 marked declined", "5515 已标记婉拒"),
      tone: "bg-destructive/15 text-destructive border-destructive/30",
    };
  }

  const effectiveCaptain = teamMap.has(selectedCaptain)
    ? selectedCaptain
    : (teams[0]?.number ?? TEAM_NUMBER);

  const handleSlotClick = async (row: AllianceRow, slot: SlotKey) => {
    if (!isAdmin) return;
    if (row.captain !== undefined) {
      setSelectedCaptain(row.captain);
    }

    const isActiveCell = state.activeSeed === row.seed && state.round === slot;
    const occupied = row[slot];
    try {
      if (isActiveCell && occupied !== undefined) {
        await assignSlot({
          eventId: event._id,
          seed: row.seed,
          slot,
          teamNumber: null,
        });
        toast.success(
          tr(`Cleared ${occupied}`, `已清空 ${occupied}`),
        );
      } else {
        await setCursor({
          eventId: event._id,
          activeSeed: row.seed,
          round: slot,
        });
      }
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : tr("Update failed", "操作失败"),
      );
    }
  };

  const handleClearSlot = async (seed: number, slot: SlotKey, teamNum: number) => {
    if (!isAdmin) return;
    setBusyTeam(teamNum);
    try {
      await assignSlot({ eventId: event._id, seed, slot, teamNumber: null });
      toast.success(tr(`Cleared ${teamNum}`, `已移除 ${teamNum}`));
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : tr("Clear failed", "移除失败"),
      );
    } finally {
      setBusyTeam(null);
    }
  };

  const handleAssignTeam = async (teamNumber: number) => {
    if (!isAdmin) return;
    const seed = state.activeSeed;
    const slot = state.round;
    setBusyTeam(teamNumber);
    try {
      await assignSlot({ eventId: event._id, seed, slot, teamNumber });
      const next = findNextOpenSlot(state.alliances, seed, slot, seed, slot);
      if (next) {
        await setCursor({
          eventId: event._id,
          activeSeed: next.seed,
          round: next.slot,
        });
        if (next.slot !== "captain") {
          const nextRow = state.alliances.find((a) => a.seed === next.seed);
          const nextCaptain =
            next.seed === seed && slot === "captain"
              ? teamNumber
              : nextRow?.captain === teamNumber
                ? undefined
                : nextRow?.captain;
          if (nextCaptain !== undefined) {
            setSelectedCaptain(nextCaptain);
          }
        }
      }
      toast.success(
        tr(
          `Assigned ${teamNumber} → Alliance #${seed} ${slotLabel(slot)}`,
          `已将 ${teamNumber} 分配至第 #${seed} 联盟 · ${slotLabel(slot)}`,
        ),
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : tr("Pick failed", "选择失败"),
      );
    } finally {
      setBusyTeam(null);
    }
  };

  const handleToggleDeclined = async (teamNumber: number) => {
    if (!isAdmin) return;
    setBusyTeam(teamNumber);
    try {
      const wasDeclined = state.declined.includes(teamNumber);
      await toggleDeclined({ eventId: event._id, teamNumber });
      toast.success(
        wasDeclined
          ? tr(`Restored ${teamNumber}`, `已恢复 ${teamNumber}`)
          : tr(`Marked ${teamNumber} declined`, `已标记 ${teamNumber} 婉拒`),
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : tr("Update failed", "操作失败"),
      );
    } finally {
      setBusyTeam(null);
    }
  };

  const handleReset = async () => {
    try {
      await resetState({ eventId: event._id });
      setResetOpen(false);
      setSelectedCaptain(TEAM_NUMBER);
      toast.success(tr("Alliance board reset", "已重置联盟选拔看板"));
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : tr("Reset failed", "重置失败"),
      );
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="flex items-center gap-1.5 text-xl font-bold tracking-tight">
              <Trophy className="size-5 text-bp-gold" />
              {tr("Live Alliance Selection", "实时联盟选拔")}
            </h1>
            <Badge className="bg-bp-blue text-white">{activeSlotLabel}</Badge>
            <Badge variant="outline" className={cn("font-semibold", status5515.tone)}>
              {status5515.text}
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground">
            {isAdmin
              ? tr(
                  "Click any slot to move the active cursor (click an active filled slot or × to clear). Pick directly from the ranker.",
                  "点击槽位移动当前光标（再次点击当前已填槽位或 × 可清空），可在右侧直接点击选择。",
                )
              : tr(
                  "Live read-only view synced from your strategy lead.",
                  "实时只读视图，与策略组长同步更新。",
                )}
          </p>
        </div>

        {isAdmin && (
          <Dialog open={resetOpen} onOpenChange={setResetOpen}>
            <DialogTrigger
              render={
                <Button variant="outline" size="sm">
                  <RotateCcw className="size-3.5" />
                  {tr("Reset Board", "重置看板")}
                </Button>
              }
            />
            <DialogContent>
              <DialogHeader>
                <DialogTitle>
                  {tr("Reset alliance selection?", "确认重置联盟选拔看板？")}
                </DialogTitle>
                <DialogDescription>
                  {tr(
                    "This clears all 8 alliances, declined teams, and resets the cursor to Alliance #1 Captain.",
                    "这将清空全部 8 个联盟槽位和婉拒列表，并将光标重置到 1 号联盟队长。",
                  )}
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button variant="outline" onClick={() => setResetOpen(false)}>
                  {tr("Cancel", "取消")}
                </Button>
                <Button variant="destructive" onClick={handleReset}>
                  {tr("Reset Board", "确认重置")}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        )}
      </div>

      <Tabs
        value={mobileTab}
        onValueChange={(v) => {
          if (v === "board" || v === "ranker") setMobileTab(v);
        }}
        className="lg:hidden"
      >
        <TabsList className="w-full">
          <TabsTrigger value="board" className="flex-1">
            {tr("Board", "选拔看板")}
          </TabsTrigger>
          <TabsTrigger value="ranker" className="flex-1">
            {tr("Captain Ranker", "搭档评分")}
          </TabsTrigger>
        </TabsList>
      </Tabs>

      <div className="grid gap-4 lg:grid-cols-12">
        <div
          className={cn(
            "space-y-4 lg:col-span-7",
            mobileTab !== "board" && "hidden lg:block",
          )}
        >
          <Card>
            {isAdmin && (
              <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 border-b px-3 py-2.5">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-muted-foreground">
                    {tr("Active slot:", "当前槽位：")}
                  </span>
                  <Badge className="bg-bp-blue text-white">{activeSlotLabel}</Badge>
                </div>
                <div className="flex items-center gap-2">
                  {availableTeams.some((t) => t.number === TEAM_NUMBER) && (
                    <Button
                      type="button"
                      size="xs"
                      className="bg-bp-gold text-bp-navy hover:bg-bp-gold/90"
                      disabled={busyTeam === TEAM_NUMBER}
                      onClick={() => void handleAssignTeam(TEAM_NUMBER)}
                    >
                      {tr("Pick 5515", "选择 5515")}
                    </Button>
                  )}
                  <div className="w-48">
                    <Select
                      value={assignPickerVal}
                      disabled={availableTeams.length === 0 || busyTeam !== null}
                      onValueChange={(val) => {
                        const num = Number(val);
                        if (Number.isFinite(num) && num > 0) {
                          setAssignPickerVal("");
                          void handleAssignTeam(num);
                        }
                      }}
                    >
                      <SelectTrigger size="sm" className="w-full">
                        <SelectValue>
                          {tr("Quick-assign team…", "直接指定队伍…")}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {availableTeams.map((t) => (
                          <SelectItem key={t.number} value={String(t.number)}>
                            {t.number} · {t.nickname}
                            {t.tier?.toLowerCase() === "dnp" ? " (DNP)" : ""}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </CardHeader>
            )}
            <CardContent className="space-y-2 p-3">
              {state.alliances.map((row) => {
                const isRowActive = state.activeSeed === row.seed;
                return (
                  <div
                    key={row.seed}
                    onClick={() => {
                      if (row.captain !== undefined) {
                        setSelectedCaptain(row.captain);
                      }
                    }}
                    className={cn(
                      "grid grid-cols-[2.25rem_1fr] items-stretch gap-2 rounded-lg border p-2 transition-colors sm:grid-cols-[2.5rem_repeat(4,minmax(0,1fr))]",
                      isRowActive && "border-bp-blue bg-bp-blue/5",
                    )}
                  >
                    <div className="flex items-center justify-center rounded-md bg-muted font-bold tabular-nums text-sm">
                      #{row.seed}
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 sm:contents">
                      {SLOTS.map(({ key, en, zh }) => {
                        const teamNum = row[key];
                        const isActiveCell = isRowActive && state.round === key;
                        const is5515 = teamNum === TEAM_NUMBER;
                        return (
                          <div
                            key={key}
                            className={cn(
                              "group relative flex min-h-14 flex-col justify-center rounded-md border px-2.5 py-1.5 text-left transition-colors",
                              isAdmin && "cursor-pointer hover:border-bp-blue/60",
                              isActiveCell &&
                                "border-bp-blue bg-bp-blue/10 ring-2 ring-bp-blue/40",
                              is5515 && "border-bp-gold bg-bp-gold/15",
                              !isActiveCell && !is5515 && "bg-background",
                            )}
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleSlotClick(row, key);
                            }}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                                {tr(en, zh)}
                              </span>
                              {isAdmin && teamNum !== undefined && (
                                <button
                                  type="button"
                                  aria-label={tr(
                                    `Clear team ${teamNum}`,
                                    `移除队伍 ${teamNum}`,
                                  )}
                                  className="rounded p-0.5 text-muted-foreground opacity-70 hover:bg-muted hover:text-destructive hover:opacity-100"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    void handleClearSlot(row.seed, key, teamNum);
                                  }}
                                >
                                  <X className="size-3" />
                                </button>
                              )}
                            </div>
                            {teamNum !== undefined ? (
                              <div className="min-w-0">
                                <span
                                  className={cn(
                                    "block text-sm font-bold leading-tight tabular-nums",
                                    is5515 && "text-bp-navy dark:text-bp-gold",
                                  )}
                                >
                                  {teamNum}
                                </span>
                                <span className="block truncate text-[10px] text-muted-foreground">
                                  {teamMap.get(teamNum) ?? ""}
                                </span>
                              </div>
                            ) : (
                              <span className="text-xs text-muted-foreground/60">
                                —
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>

          <Card className="py-3">
            <CardHeader className="pb-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="text-sm">
                  {tr("Declined / Unavailable", "婉拒 / 不可选队伍")} (
                  {state.declined.length})
                </CardTitle>
                {isAdmin && availableTeams.length > 0 && (
                  <div className="w-48">
                    <Select
                      value={declinePickerVal}
                      onValueChange={(val) => {
                        const num = Number(val);
                        if (Number.isFinite(num) && num > 0) {
                          setDeclinePickerVal("");
                          void handleToggleDeclined(num);
                        }
                      }}
                    >
                      <SelectTrigger size="sm" className="w-full">
                        <SelectValue>
                          {tr("Mark declined…", "标记婉拒…")}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {availableTeams.map((t) => (
                          <SelectItem key={t.number} value={String(t.number)}>
                            {t.number} · {t.nickname}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
              </div>
            </CardHeader>
            <CardContent className="pt-0">
              {state.declined.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  {tr("No declined teams yet.", "暂无婉拒队伍。")}
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {state.declined.map((teamNum) =>
                    isAdmin ? (
                      <Button
                        key={teamNum}
                        type="button"
                        size="xs"
                        variant="destructive"
                        disabled={busyTeam === teamNum}
                        onClick={() => handleToggleDeclined(teamNum)}
                        aria-label={tr(
                          `Undo declined for ${teamNum}`,
                          `撤销 ${teamNum} 的婉拒标记`,
                        )}
                      >
                        <span className="tabular-nums font-bold">{teamNum}</span>
                        <X className="size-3" />
                      </Button>
                    ) : (
                      <Badge
                        key={teamNum}
                        variant="destructive"
                        className="tabular-nums"
                      >
                        {teamNum}
                      </Badge>
                    ),
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <div
          className={cn(
            "lg:col-span-5",
            mobileTab !== "ranker" && "hidden lg:block",
          )}
        >
          <PartnerRankerPanel
            teams={teams}
            captainTeamNumber={effectiveCaptain}
            onCaptainChange={setSelectedCaptain}
            excludedTeamNumbers={excludedTeamNumbers}
            isAdmin={isAdmin}
            activeSlotLabel={activeSlotLabel}
            onPickTeam={handleAssignTeam}
            onToggleDeclined={handleToggleDeclined}
            busyTeam={busyTeam}
          />
        </div>
      </div>
    </div>
  );
}
