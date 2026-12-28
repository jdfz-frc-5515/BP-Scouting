import { useMutation, useQuery } from "convex/react";
import { RotateCcw, X } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { api } from "../../convex/_generated/api";
import { PartnerRankerPanel } from "@/components/alliance/PartnerRankerPanel";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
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

// Standard FRC serpentine selection sequence: C 1->8, P1 1->8, P2 8->1, Backup 1->8.
const PICK_ORDER: { seed: number; slot: SlotKey }[] = [
  ...Array.from({ length: 8 }, (_, i) => ({
    seed: i + 1,
    slot: "captain" as SlotKey,
  })),
  ...Array.from({ length: 8 }, (_, i) => ({
    seed: i + 1,
    slot: "pick1" as SlotKey,
  })),
  ...Array.from({ length: 8 }, (_, i) => ({
    seed: 8 - i,
    slot: "pick2" as SlotKey,
  })),
  ...Array.from({ length: 8 }, (_, i) => ({
    seed: i + 1,
    slot: "backup" as SlotKey,
  })),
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
    if (
      candidate.seed === justAssignedSeed &&
      candidate.slot === justAssignedSlot
    ) {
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
        (t) =>
          !pickedTeams.has(t.number) &&
          !(state?.declined ?? []).includes(t.number),
      ),
    [teams, pickedTeams, state],
  );

  const slotLabel = (slot: SlotKey) => {
    const found = SLOTS.find((s) => s.key === slot);
    return found ? tr(found.en, found.zh) : slot;
  };

  if (event === null) {
    return (
      <p className="text-[15px] text-muted-foreground">
        {tr("No active event.", "当前无激活赛事。")}
      </p>
    );
  }
  if (event === undefined || state === undefined || teams === undefined) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-72" />
        <div className="grid gap-8 lg:grid-cols-12">
          <Skeleton className="h-96 lg:col-span-7" />
          <Skeleton className="h-96 lg:col-span-5" />
        </div>
      </div>
    );
  }

  if (state === null) {
    return (
      <section className="max-w-xl border-y border-border py-10">
        <h1 className="font-display text-[clamp(1.75rem,3vw,2.25rem)] leading-[1.1] font-bold text-foreground">
          {tr("Live alliance selection", "实时联盟选拔")}
        </h1>
        {isAdmin ? (
          <div className="mt-4 space-y-5">
            <p className="text-[15px] text-muted-foreground">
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
              {tr("Start alliance selection", "开始联盟选拔")}
            </Button>
          </div>
        ) : (
          <p className="mt-3 text-[15px] text-muted-foreground">
            {tr(
              "Waiting for an admin to start the live alliance selection board.",
              "正在等待管理员开启实时联盟选拔看板。",
            )}
          </p>
        )}
      </section>
    );
  }

  const activeSlotLabel = `${tr("Alliance", "联盟")} #${state.activeSeed} · ${slotLabel(state.round)}`;

  let status5515: { text: string; toneClass: string } = {
    text: tr("5515 is available", "5515 仍可被选择"),
    toneClass: "text-primary",
  };
  for (const row of state.alliances) {
    if (row.captain === TEAM_NUMBER) {
      status5515 = {
        text: tr(
          `5515 is Captain, Alliance #${row.seed}`,
          `5515 为第 #${row.seed} 联盟队长`,
        ),
        toneClass: "text-amber-800 dark:text-bp-gold",
      };
      break;
    }
    const pickedSlot = (["pick1", "pick2", "backup"] as const).find(
      (k) => row[k] === TEAM_NUMBER,
    );
    if (pickedSlot) {
      status5515 = {
        text: tr(
          `5515 picked on Alliance #${row.seed} (${slotLabel(pickedSlot)})`,
          `5515 加入第 #${row.seed} 联盟 (${slotLabel(pickedSlot)})`,
        ),
        toneClass: "text-emerald-700 dark:text-emerald-400",
      };
      break;
    }
  }
  if (state.declined.includes(TEAM_NUMBER)) {
    status5515 = {
      text: tr("5515 declined", "5515 已标记婉拒"),
      toneClass: "text-destructive",
    };
  }

  const effectiveCaptain = teamMap.has(selectedCaptain)
    ? selectedCaptain
    : (teams[0]?.number ?? TEAM_NUMBER);

  const handleSlotClick = async (row: AllianceRow, slot: SlotKey) => {
    if (row.captain !== undefined) {
      setSelectedCaptain(row.captain);
    }
    if (!isAdmin) return;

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
        toast.success(tr(`Cleared ${occupied}`, `已清空 ${occupied}`));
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

  const handleClearSlot = async (
    seed: number,
    slot: SlotKey,
    teamNum: number,
  ) => {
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
          `Assigned ${teamNumber} to Alliance #${seed} ${slotLabel(slot)}`,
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
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-5">
        <div className="min-w-0 space-y-1.5">
          <h1 className="font-display text-[clamp(1.75rem,3vw,2.25rem)] leading-[1.1] font-bold text-foreground">
            {tr("Live alliance selection", "实时联盟选拔")}
          </h1>
          <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px] text-muted-foreground tabular-nums">
            <span className={cn("font-semibold", status5515.toneClass)}>
              {status5515.text}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {tr("Cursor:", "当前光标：")}{" "}
              <strong className="font-semibold text-foreground">
                {activeSlotLabel}
              </strong>
            </span>
            <span className="hidden sm:inline" aria-hidden="true">
              ·
            </span>
            <span className="hidden sm:inline">
              {isAdmin
                ? tr(
                    "Select any slot to move the cursor, or pick directly from the ranker.",
                    "点击槽位移动光标，或在右侧搭档评分中直接选择。",
                  )
                : tr(
                    "Live read-only view synced from strategy lead.",
                    "实时只读视图，与策略组长同步更新。",
                  )}
            </span>
          </p>
        </div>

        {isAdmin && (
          <AlertDialog open={resetOpen} onOpenChange={setResetOpen}>
            <AlertDialogTrigger
              render={
                <Button variant="outline" size="sm" className="text-[13px]">
                  <RotateCcw className="size-4" />
                  {tr("Reset board", "重置看板")}
                </Button>
              }
            />
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>
                  {tr("Reset alliance selection?", "确认重置联盟选拔看板？")}
                </AlertDialogTitle>
                <AlertDialogDescription>
                  {tr(
                    "This clears all 8 alliances, declined teams, and resets the cursor to Alliance #1 Captain.",
                    "这将清空全部 8 个联盟槽位和婉拒列表，并将光标重置到 1 号联盟队长。",
                  )}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>
                  {tr("Cancel", "取消")}
                </AlertDialogCancel>
                <AlertDialogAction variant="destructive" onClick={handleReset}>
                  {tr("Reset board", "确认重置")}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}
      </header>

      <div
        role="group"
        aria-label={tr("Alliance view", "选拔视图")}
        className="bp-segmented w-full lg:hidden"
      >
        <button
          type="button"
          className="bp-segmented-item"
          aria-pressed={mobileTab === "board"}
          data-active={mobileTab === "board" ? "true" : "false"}
          onClick={() => setMobileTab("board")}
        >
          {tr("Board", "选拔看板")}
        </button>
        <button
          type="button"
          className="bp-segmented-item"
          aria-pressed={mobileTab === "ranker"}
          data-active={mobileTab === "ranker" ? "true" : "false"}
          onClick={() => setMobileTab("ranker")}
        >
          {tr("Captain ranker", "搭档评分")}
        </button>
      </div>

      <div className="grid gap-8 lg:grid-cols-12">
        <div
          className={cn(
            "space-y-8 lg:col-span-7",
            mobileTab !== "board" && "hidden lg:block",
          )}
        >
          <section aria-label={tr("Selection board", "选拔看板")} className="space-y-4">
            {isAdmin && (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-[13px] text-muted-foreground tabular-nums">
                  {tr("Active slot:", "当前槽位：")}{" "}
                  <strong className="font-semibold text-primary">
                    {activeSlotLabel}
                  </strong>
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  {availableTeams.some((t) => t.number === TEAM_NUMBER) && (
                    <Button
                      type="button"
                      size="sm"
                      className="bg-bp-gold text-[13px] font-semibold text-bp-navy hover:bg-bp-gold/90"
                      disabled={busyTeam === TEAM_NUMBER}
                      onClick={() => void handleAssignTeam(TEAM_NUMBER)}
                    >
                      {tr("Pick 5515", "选择 5515")}
                    </Button>
                  )}
                  <div className="w-52">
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
                      <SelectTrigger size="sm" className="w-full text-[13px]">
                        <SelectValue>
                          {tr("Quick-assign team...", "直接指定队伍...")}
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
              </div>
            )}

            <div className="overflow-hidden border-y border-border">
              <div className="hidden grid-cols-[3.25rem_repeat(4,minmax(0,1fr))] border-b border-border py-2.5 text-[13px] font-medium text-muted-foreground sm:grid">
                <div className="px-2">{tr("Seed", "种子")}</div>
                {SLOTS.map(({ key, en, zh }) => (
                  <div key={key} className="px-3">
                    {tr(en, zh)}
                  </div>
                ))}
              </div>

              <div className="divide-y divide-border">
                {state.alliances.map((row) => {
                  const isRowActive = state.activeSeed === row.seed;
                  return (
                    <div
                      key={row.seed}
                      className={cn(
                        "grid grid-cols-[2.75rem_1fr] items-stretch transition-[background-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] sm:grid-cols-[3.25rem_repeat(4,minmax(0,1fr))]",
                        isRowActive && "bg-primary/[0.03]",
                      )}
                    >
                      <div
                        className={cn(
                          "font-display flex items-center justify-center border-r border-border text-[15px] font-bold tabular-nums",
                          isRowActive
                            ? "text-primary"
                            : "text-muted-foreground",
                        )}
                      >
                        #{row.seed}
                      </div>

                      <div className="grid grid-cols-2 sm:contents">
                        {SLOTS.map(({ key, en, zh }, slotIdx) => {
                          const teamNum = row[key];
                          const isActiveCell =
                            isRowActive && state.round === key;
                          const is5515 = teamNum === TEAM_NUMBER;
                          const canInteract =
                            isAdmin || row.captain !== undefined;
                          const label =
                            teamNum !== undefined
                              ? tr(
                                  `Alliance #${row.seed} ${en}: ${teamNum} ${teamMap.get(teamNum) ?? ""}`,
                                  `第 #${row.seed} 联盟${zh}：${teamNum} ${teamMap.get(teamNum) ?? ""}`,
                                )
                              : tr(
                                  `Alliance #${row.seed} ${en}: empty`,
                                  `第 #${row.seed} 联盟${zh}：空`,
                                );

                          return (
                            <div
                              key={key}
                              className={cn(
                                "relative flex min-h-16 items-stretch",
                                slotIdx % 2 === 0 && "border-r border-border sm:border-r",
                                slotIdx < 2 && "border-b border-border sm:border-b-0",
                                slotIdx === 1 && "sm:border-r sm:border-border",
                                slotIdx === 3 && "sm:border-r-0",
                                is5515 && "bg-bp-gold/12 border-l-2 border-l-bp-gold",
                                isActiveCell &&
                                  "bg-primary/[0.08] ring-2 ring-ring ring-inset",
                              )}
                            >
                              <button
                                type="button"
                                disabled={!canInteract}
                                aria-pressed={isAdmin ? isActiveCell : undefined}
                                aria-label={label}
                                onClick={() => void handleSlotClick(row, key)}
                                className={cn(
                                  "flex w-full min-w-0 flex-col justify-center px-3 py-2 text-left transition-[background-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
                                  canInteract && "cursor-pointer hover:bg-secondary/60",
                                  !canInteract && "cursor-default",
                                  isAdmin && teamNum !== undefined && "pr-8",
                                )}
                              >
                                <span className="text-[13px] text-muted-foreground sm:hidden">
                                  {tr(en, zh)}
                                </span>
                                {teamNum !== undefined ? (
                                  <span className="min-w-0">
                                    <span
                                      className={cn(
                                        "block text-[15px] leading-tight font-bold tabular-nums",
                                        is5515
                                          ? "text-amber-800 dark:text-bp-gold"
                                          : "text-foreground",
                                      )}
                                    >
                                      {teamNum}
                                    </span>
                                    <span className="block truncate text-[13px] text-muted-foreground">
                                      {teamMap.get(teamNum) ?? ""}
                                    </span>
                                  </span>
                                ) : (
                                  <span className="text-[15px] text-muted-foreground/60 tabular-nums">
                                    -
                                  </span>
                                )}
                              </button>

                              {isAdmin && teamNum !== undefined && (
                                <button
                                  type="button"
                                  disabled={busyTeam === teamNum}
                                  aria-label={tr(
                                    `Clear team ${teamNum}`,
                                    `移除队伍 ${teamNum}`,
                                  )}
                                  onClick={() =>
                                    void handleClearSlot(row.seed, key, teamNum)
                                  }
                                  className="absolute top-1.5 right-1.5 z-10 inline-flex size-6 items-center justify-center rounded-md text-muted-foreground transition-[color,background-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-secondary hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                >
                                  <X className="size-3.5" />
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          <section className="space-y-3 border-b border-border pb-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
              <h2 className="bp-section-title text-foreground">
                {tr("Declined teams", "婉拒队伍")}{" "}
                <span className="font-sans text-[15px] font-normal text-muted-foreground tabular-nums">
                  ({state.declined.length})
                </span>
              </h2>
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
                    <SelectTrigger size="sm" className="w-full text-[13px]">
                      <SelectValue>
                        {tr("Mark declined...", "标记婉拒...")}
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

            {state.declined.length === 0 ? (
              <p className="text-[13px] text-muted-foreground">
                {tr("No declined teams yet.", "暂无婉拒队伍。")}
              </p>
            ) : isAdmin ? (
              <div className="flex flex-wrap items-center gap-2">
                {state.declined.map((teamNum) => (
                  <Button
                    key={teamNum}
                    type="button"
                    size="sm"
                    variant="outline"
                    className="border-destructive/40 text-[13px] text-destructive hover:bg-destructive/10 hover:text-destructive"
                    disabled={busyTeam === teamNum}
                    onClick={() => void handleToggleDeclined(teamNum)}
                    aria-label={tr(
                      `Undo declined for ${teamNum}`,
                      `撤销 ${teamNum} 的婉拒标记`,
                    )}
                  >
                    <span className="font-semibold tabular-nums">{teamNum}</span>
                    <X className="size-3.5" />
                  </Button>
                ))}
              </div>
            ) : (
              <p className="text-[15px] text-destructive tabular-nums">
                {state.declined.join(", ")}
              </p>
            )}
          </section>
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
