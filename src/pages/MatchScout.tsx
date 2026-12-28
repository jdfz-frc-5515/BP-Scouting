import { useConvex, useMutation, useQuery } from "convex/react";
import { ArrowLeft, ClipboardList, StickyNote } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router";
import { toast } from "sonner";
import { api } from "../../convex/_generated/api";
import type { Doc, Id } from "../../convex/_generated/dataModel";
import { FieldInput, RatingRow } from "@/components/scout/Stepper";
import { SuperNotesPanel } from "@/components/scout/SuperNotesPanel";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  TEAM_NUMBER,
  computeMatchPoints,
  defaultMatchMetrics,
  formatMatchLabel,
  matchSections,
  tags as gameTags,
  type MetricValue,
} from "@/config/gameConfig";
import {
  clearDraft,
  enqueueRetry,
  loadDraft,
  saveDraft,
} from "@/lib/draftQueue";
import { useI18n } from "@/lib/i18n";
import { useActiveEvent } from "@/lib/useActiveEvent";
import { cn } from "@/lib/utils";

type MatchDraft = {
  metrics: Record<string, MetricValue>;
  playedDefense: boolean;
  driverRating: number;
  defenseRating: number;
  tags: string[];
  autoNotes: string;
  teleopNotes: string;
  endgameNotes: string;
};

function safeDecode(raw: string | undefined): string {
  if (!raw) return "";
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

function isNetworkError(err: unknown): boolean {
  if (typeof navigator !== "undefined" && !navigator.onLine) return true;
  if (!(err instanceof Error)) return false;
  return /network|fetch|offline|timeout|connection|disconnect|socket/i.test(
    err.message,
  );
}

function buildInitialDraft(report: Doc<"matchReports">): MatchDraft {
  return {
    metrics: { ...defaultMatchMetrics(), ...report.metrics },
    playedDefense: report.playedDefense,
    driverRating: report.driverRating,
    defenseRating: report.defenseRating ?? 5,
    tags: report.tags,
    autoNotes: report.autoNotes,
    teleopNotes: report.teleopNotes,
    endgameNotes: report.endgameNotes ?? "",
  };
}

function MatchScoutForm({
  eventId,
  matchKey,
  matchLabel,
  report,
  nickname,
  isEditMode,
  onDone,
  onRelease,
}: {
  eventId: Id<"events">;
  matchKey: string;
  matchLabel: string;
  report: Doc<"matchReports">;
  nickname: string | null;
  isEditMode: boolean;
  onDone: () => void;
  onRelease?: () => Promise<void>;
}) {
  const { tr, localize } = useI18n();
  const convex = useConvex();
  const submitReport = useMutation(api.matches.submitReport);
  const draftKey = `bp:draft:match:${eventId}:${matchKey}:${report.teamNumber}:${report._id}`;

  const [restoredState] = useState(() => {
    if (isEditMode) return { data: buildInitialDraft(report), fromDraft: false };
    const saved = loadDraft<MatchDraft>(draftKey);
    if (!saved) return { data: buildInitialDraft(report), fromDraft: false };
    return {
      data: {
        ...saved.data,
        endgameNotes: saved.data.endgameNotes ?? "",
        metrics: { ...defaultMatchMetrics(), ...saved.data.metrics },
      },
      fromDraft: true,
    };
  });

  const [metrics, setMetrics] = useState<Record<string, MetricValue>>(
    restoredState.data.metrics,
  );
  const [playedDefense, setPlayedDefense] = useState(
    restoredState.data.playedDefense,
  );
  const [driverRating, setDriverRating] = useState(
    restoredState.data.driverRating,
  );
  const [defenseRating, setDefenseRating] = useState(
    restoredState.data.defenseRating,
  );
  const [selectedTags, setSelectedTags] = useState<string[]>(
    restoredState.data.tags,
  );
  const [autoNotes, setAutoNotes] = useState(restoredState.data.autoNotes);
  const [teleopNotes, setTeleopNotes] = useState(restoredState.data.teleopNotes);
  const [endgameNotes, setEndgameNotes] = useState(
    restoredState.data.endgameNotes,
  );
  const [fromDraft, setFromDraft] = useState(restoredState.fromDraft);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (isEditMode) return;
    saveDraft<MatchDraft>(draftKey, {
      metrics,
      playedDefense,
      driverRating,
      defenseRating,
      tags: selectedTags,
      autoNotes,
      teleopNotes,
      endgameNotes,
    });
  }, [
    isEditMode,
    draftKey,
    metrics,
    playedDefense,
    driverRating,
    defenseRating,
    selectedTags,
    autoNotes,
    teleopNotes,
    endgameNotes,
  ]);

  const points = useMemo(() => computeMatchPoints(metrics), [metrics]);

  const resetToServer = () => {
    const base = buildInitialDraft(report);
    setMetrics(base.metrics);
    setPlayedDefense(base.playedDefense);
    setDriverRating(base.driverRating);
    setDefenseRating(base.defenseRating);
    setSelectedTags(base.tags);
    setAutoNotes(base.autoNotes);
    setTeleopNotes(base.teleopNotes);
    setEndgameNotes(base.endgameNotes);
    setFromDraft(false);
    clearDraft(draftKey);
  };

  const submit = async () => {
    const payload = {
      reportId: report._id,
      metrics,
      playedDefense,
      driverRating,
      ...(playedDefense ? { defenseRating } : {}),
      tags: selectedTags,
      autoNotes,
      teleopNotes,
      endgameNotes,
    };
    const isOffline =
      (typeof navigator !== "undefined" && !navigator.onLine) ||
      !convex.connectionState().isWebSocketConnected;
    if (isOffline) {
      enqueueRetry({
        kind: "match",
        label: `${matchLabel} · ${report.teamNumber}`,
        payload,
      });
      clearDraft(draftKey);
      toast.warning(
        tr(
          "Offline: report queued for auto-sync",
          "网络断开，报告已加入队列，联网后自动同步",
        ),
      );
      onDone();
      return;
    }
    setBusy(true);
    try {
      await submitReport(payload);
      clearDraft(draftKey);
      toast.success(
        isEditMode
          ? tr(
              `${matchLabel} · ${report.teamNumber} updated`,
              `${matchLabel} · ${report.teamNumber} 已更新`,
            )
          : tr(
              `${matchLabel} · ${report.teamNumber} submitted`,
              `${matchLabel} · ${report.teamNumber} 已提交`,
            ),
      );
      onDone();
    } catch (err) {
      if (isNetworkError(err)) {
        enqueueRetry({
          kind: "match",
          label: `${matchLabel} · ${report.teamNumber}`,
          payload,
        });
        clearDraft(draftKey);
        toast.warning(
          tr(
            "Offline: report queued for auto-sync",
            "网络断开，报告已加入队列，联网后自动同步",
          ),
        );
        onDone();
      } else {
        toast.error(
          err instanceof Error ? err.message : tr("Submit failed", "提交失败"),
        );
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-[clamp(1.75rem,3vw,2.25rem)] leading-[1.1] font-bold tracking-[-0.03em] text-foreground tabular-nums">
            {matchLabel}{" "}
            <span
              className={cn(
                report.alliance === "red"
                  ? "text-alliance-red"
                  : "text-alliance-blue",
              )}
            >
              {report.teamNumber}
            </span>
          </h1>
          {(nickname || report.claimRole === "secondary" || isEditMode) && (
            <p className="mt-1.5 text-[13px] text-muted-foreground">
              {[
                nickname,
                report.claimRole === "secondary"
                  ? tr("2nd-check", "复核/训练")
                  : null,
                isEditMode ? tr("Editing", "管理员编辑") : null,
              ]
                .filter(Boolean)
                .join(", ")}
            </p>
          )}
        </div>
        {isEditMode ? (
          <Button
            type="button"
            variant="ghost"
            className="h-9 px-3 text-[13px]"
            onClick={onDone}
          >
            {tr("Cancel", "取消")}
          </Button>
        ) : (
          onRelease && (
            <Button
              type="button"
              variant="ghost"
              className="h-9 px-3 text-[13px]"
              disabled={busy}
              onClick={() => {
                clearDraft(draftKey);
                void onRelease();
              }}
            >
              {tr("Release", "释放认领")}
            </Button>
          )
        )}
      </header>

      {fromDraft && !isEditMode && (
        <div className="flex items-center justify-between gap-3 border-l-2 border-l-bp-gold bg-bp-gold/10 px-3.5 py-2.5 text-[13px]">
          <span className="text-foreground">
            {tr("Draft restored from this device.", "已恢复本机暂存草稿。")}
          </span>
          <Button
            type="button"
            variant="ghost"
            className="h-8 px-2.5 text-[13px]"
            onClick={resetToServer}
          >
            {tr("Reset", "重置")}
          </Button>
        </div>
      )}

      <div className="sticky top-15 z-20 -mx-4 border-t border-b border-border bg-background/95 backdrop-blur-sm sm:mx-0 sm:rounded-lg sm:border">
        <div className="grid grid-cols-4 divide-x divide-border text-center tabular-nums">
          <div className="px-2 py-2.5">
            <p className="text-[13px] text-muted-foreground">
              {tr("Auto", "自动")}
            </p>
            <p className="font-display text-[1.25rem] leading-tight font-semibold text-foreground">
              {points.auto}
            </p>
          </div>
          <div className="px-2 py-2.5">
            <p className="text-[13px] text-muted-foreground">
              {tr("Teleop", "手动")}
            </p>
            <p className="font-display text-[1.25rem] leading-tight font-semibold text-foreground">
              {points.teleop}
            </p>
          </div>
          <div className="px-2 py-2.5">
            <p className="text-[13px] text-muted-foreground">
              {tr("Endgame", "终局")}
            </p>
            <p className="font-display text-[1.25rem] leading-tight font-semibold text-foreground">
              {points.endgame}
            </p>
          </div>
          <div className="px-2 py-2.5">
            <p className="text-[13px] text-muted-foreground">
              {tr("Total", "总分")}
            </p>
            <p className="font-display text-[1.25rem] leading-tight font-bold text-primary">
              {points.total}
            </p>
          </div>
        </div>
      </div>

      {matchSections.map((section) => (
        <section
          key={section.key}
          className="space-y-4 border-t border-border pt-6"
        >
          <h2 className="bp-section-title text-foreground">
            {localize(section.label)}
          </h2>
          {section.fields.map((field) => (
            <FieldInput
              key={field.key}
              field={field}
              value={metrics[field.key]}
              onChange={(next) =>
                setMetrics((prev) => ({ ...prev, [field.key]: next }))
              }
            />
          ))}
          {section.key === "auto" && (
            <Textarea
              className="text-[15px] md:text-[15px]"
              placeholder={tr("Auto notes", "自动阶段备注")}
              value={autoNotes}
              onChange={(e) => setAutoNotes(e.target.value)}
            />
          )}
          {section.key === "teleop" && (
            <>
              <label className="flex min-h-12 cursor-pointer items-center justify-between gap-3 rounded-lg border border-border bg-card px-3.5 py-2.5 transition-[background-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-secondary/50">
                <span className="text-[15px] font-medium text-foreground">
                  {tr("Played defense", "参与防守")}
                </span>
                <Switch
                  checked={playedDefense}
                  onCheckedChange={setPlayedDefense}
                />
              </label>
              <Textarea
                className="text-[15px] md:text-[15px]"
                placeholder={tr("Teleop notes", "手动阶段备注")}
                value={teleopNotes}
                onChange={(e) => setTeleopNotes(e.target.value)}
              />
            </>
          )}
          {section.key === "endgame" && (
            <Textarea
              className="text-[15px] md:text-[15px]"
              placeholder={tr("Endgame notes", "终局备注")}
              value={endgameNotes}
              onChange={(e) => setEndgameNotes(e.target.value)}
            />
          )}
        </section>
      ))}

      <section className="space-y-4 border-t border-border pt-6">
        <h2 className="bp-section-title text-foreground">
          {tr("Ratings and tags", "评分与标签")}
        </h2>
        <RatingRow
          label={tr("Driver rating", "操作手评分")}
          value={driverRating}
          onChange={setDriverRating}
        />
        {playedDefense && (
          <RatingRow
            label={tr("Defense rating", "防守评分")}
            value={defenseRating}
            onChange={setDefenseRating}
          />
        )}
        <div className="space-y-2">
          <Label className="text-[13px] font-medium text-foreground">
            {tr("Tags", "标签")}
          </Label>
          <div className="flex flex-wrap gap-2">
            {gameTags.map((tag) => {
              const active = selectedTags.includes(tag.key);
              return (
                <button
                  key={tag.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() =>
                    setSelectedTags((prev) =>
                      active
                        ? prev.filter((t) => t !== tag.key)
                        : [...prev, tag.key],
                    )
                  }
                  className={cn(
                    "min-h-9 rounded-md border px-3 py-1.5 text-[13px] font-medium transition-[color,background-color,border-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2",
                    active
                      ? tag.sentiment === "neg"
                        ? "border-destructive bg-destructive text-white"
                        : tag.sentiment === "pos"
                          ? "border-emerald-600 bg-emerald-600 text-white"
                          : "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-card text-foreground hover:bg-secondary",
                  )}
                >
                  {localize(tag.label)}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <Button
        type="button"
        className="h-12 w-full text-[15px] font-semibold"
        disabled={busy}
        onClick={() => void submit()}
      >
        {busy
          ? tr("Submitting...", "提交中...")
          : isEditMode
            ? tr("Save changes", "保存修改")
            : tr(
                `Submit ${matchLabel} · ${report.teamNumber}`,
                `提交 ${matchLabel} · ${report.teamNumber}`,
              )}
      </Button>
    </div>
  );
}

export function MatchScout() {
  const { tr } = useI18n();
  const { matchKey: rawMatchKey } = useParams();
  const [searchParams] = useSearchParams();
  const matchKey = safeDecode(rawMatchKey);
  const editId = searchParams.get("edit");
  const navigate = useNavigate();

  const event = useActiveEvent();
  const me = useQuery(api.users.currentUser);
  const board = useQuery(
    api.matches.matchBoard,
    event && matchKey ? { eventId: event._id, matchKey } : "skip",
  );
  const claimRobot = useMutation(api.matches.claimRobot);
  const releaseClaim = useMutation(api.matches.releaseClaim);

  const [tab, setTab] = useState<"scout" | "super">("scout");
  const [secondaryMode, setSecondaryMode] = useState(false);
  const [busy, setBusy] = useState(false);

  const isAdmin = me?.role === "admin";
  const myClaimedSlot = board?.slots.find(
    (s) => s.myReport?.status === "claimed",
  );
  const activeReportId =
    editId && isAdmin
      ? (editId as Id<"matchReports">)
      : myClaimedSlot?.myReport?._id;
  const activeReport = useQuery(
    api.matches.getReport,
    activeReportId ? { reportId: activeReportId } : "skip",
  );

  if (event === null) {
    return (
      <p className="text-[15px] text-muted-foreground">
        {tr("No active event.", "当前无激活赛事。")}
      </p>
    );
  }
  if (!event || board === undefined || me === undefined) {
    return <Skeleton className="h-60 w-full" />;
  }
  if (board === null) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <p className="text-[15px] text-muted-foreground">
          {tr("Match not found.", "未找到该场次。")}
        </p>
        <Button
          nativeButton={false}
          variant="outline"
          className="h-9 px-3 text-[13px]"
          render={<Link to="/matches" />}
        >
          {tr("Back to matches", "返回赛程")}
        </Button>
      </div>
    );
  }

  const matchLabel = formatMatchLabel(
    board.match.compLevel,
    board.match.setNumber,
    board.match.matchNumber,
  );
  const isEditMode = Boolean(editId);

  const claim = async (teamNumber: number) => {
    setBusy(true);
    try {
      await claimRobot({
        eventId: event._id,
        matchKey,
        teamNumber,
        mode: secondaryMode ? "secondary" : "primary",
      });
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : tr("Claim failed", "认领失败"),
      );
    } finally {
      setBusy(false);
    }
  };

  const release = async (reportId: Id<"matchReports">) => {
    setBusy(true);
    try {
      await releaseClaim({ reportId });
      toast.success(tr("Claim released", "已释放认领"));
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : tr("Release failed", "释放失败"),
      );
    } finally {
      setBusy(false);
    }
  };

  const slotNickname = (teamNumber: number) =>
    board.slots.find((s) => s.teamNumber === teamNumber)?.nickname ?? null;

  const redSlots = board.slots.filter((s) => s.alliance === "red");
  const blueSlots = board.slots.filter((s) => s.alliance === "blue");

  const renderAllianceColumn = (
    title: string,
    alliance: "red" | "blue",
    slots: typeof board.slots,
  ) => (
    <section>
      <h2
        className={cn(
          "bp-section-title border-b-2 pb-2",
          alliance === "red"
            ? "border-alliance-red text-alliance-red"
            : "border-alliance-blue text-alliance-blue",
        )}
      >
        {title}
      </h2>
      <div className="divide-y divide-border border-b border-border">
        {slots.map((s) => {
          const primary = s.primaryReport;
          const is5515 = s.teamNumber === TEAM_NUMBER;
          const alreadyMineSubmitted = s.myReport?.status === "submitted";
          const canClaimPrimary = !primary && !alreadyMineSubmitted;
          const canClaimSecondary = !alreadyMineSubmitted;
          const canClaim = secondaryMode ? canClaimSecondary : canClaimPrimary;
          const stuckClaims = [
            ...(primary && primary.status === "claimed" ? [primary] : []),
            ...s.secondaryReports.filter((r) => r.status === "claimed"),
          ];

          return (
            <div
              key={s.teamNumber}
              className={cn(
                "space-y-2 border-l-2 py-3.5 pl-3",
                is5515 ? "border-l-bp-gold" : "border-l-transparent",
              )}
            >
              <button
                type="button"
                disabled={busy || !canClaim}
                onClick={() => void claim(s.teamNumber)}
                className="flex w-full items-center justify-between gap-3 text-left transition-[opacity] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-65"
              >
                <div className="min-w-0">
                  <div className="flex items-baseline gap-2">
                    <span className="font-display text-[1.25rem] leading-tight font-bold text-foreground tabular-nums">
                      {s.teamNumber}
                    </span>
                    {is5515 && (
                      <span className="text-[13px] font-semibold text-amber-800 dark:text-bp-gold">
                        5515
                      </span>
                    )}
                  </div>
                  {s.nickname && (
                    <p className="truncate text-[13px] text-muted-foreground">
                      {s.nickname}
                    </p>
                  )}
                </div>
                <span
                  className={cn(
                    "shrink-0 text-[13px] font-medium",
                    canClaim && !primary
                      ? "text-primary"
                      : "text-muted-foreground",
                  )}
                >
                  {alreadyMineSubmitted
                    ? tr("Submitted by you", "你已提交")
                    : !primary
                      ? tr("Open", "空闲")
                      : `${primary.status === "submitted" ? tr("Done", "已交") : tr("Claimed", "已占")} · ${primary.scoutName}`}
                </span>
              </button>

              {(s.secondaryReports.length > 0 ||
                (isAdmin && stuckClaims.length > 0)) && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[13px] text-muted-foreground">
                  <div className="min-w-0 space-y-0.5">
                    {s.secondaryReports.map((r) => (
                      <p key={r._id} className="truncate">
                        {tr("2nd", "复核")}: {r.scoutName} (
                        {r.status === "submitted"
                          ? tr("done", "已交")
                          : tr("claimed", "已占")}
                        )
                      </p>
                    ))}
                  </div>
                  {isAdmin && stuckClaims.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {stuckClaims.map((claimDoc) => (
                        <Button
                          key={claimDoc._id}
                          type="button"
                          variant="outline"
                          disabled={busy}
                          className="h-8 px-2.5 text-[13px]"
                          onClick={() => void release(claimDoc._id)}
                        >
                          {tr("Release", "释放")} {claimDoc.scoutName}
                        </Button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );

  return (
    <div
      className={cn(
        "mx-auto space-y-6",
        activeReportId && tab === "scout" ? "max-w-xl" : "max-w-2xl",
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/matches"
          className="inline-flex items-center gap-1.5 text-[13px] font-medium text-muted-foreground transition-[color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          {tr("Matches", "赛程")}
        </Link>
        <div
          role="tablist"
          aria-label={tr("Match workspace", "比赛工作区")}
          className="bp-segmented"
        >
          <button
            type="button"
            role="tab"
            data-active={tab === "scout"}
            aria-selected={tab === "scout"}
            className="bp-segmented-item gap-1.5 px-3 text-[13px]"
            onClick={() => setTab("scout")}
          >
            <ClipboardList className="size-4" />
            {tr("Robot scouting", "比赛记录")}
          </button>
          <button
            type="button"
            role="tab"
            data-active={tab === "super"}
            aria-selected={tab === "super"}
            className="bp-segmented-item gap-1.5 px-3 text-[13px]"
            onClick={() => setTab("super")}
          >
            <StickyNote className="size-4" />
            {tr("Super notes", "观察笔记")}
          </button>
        </div>
      </div>

      {tab === "super" ? (
        <div className="space-y-4">
          <h1 className="font-display text-[clamp(1.75rem,3vw,2.25rem)] leading-[1.1] font-bold tracking-[-0.03em] text-foreground tabular-nums">
            {matchLabel}
          </h1>
          <SuperNotesPanel
            eventId={event._id}
            matchKey={matchKey}
            redTeams={board.match.redTeams}
            blueTeams={board.match.blueTeams}
            matchLabel={matchLabel}
          />
        </div>
      ) : isEditMode && !isAdmin ? (
        <div className="space-y-3 border-t border-b border-border py-6 text-[15px]">
          <p className="font-medium text-destructive">
            {tr(
              "Only admins can edit submitted reports.",
              "仅管理员可编辑已提交的报告。",
            )}
          </p>
          <Button
            variant="outline"
            className="h-9 px-3 text-[13px]"
            onClick={() =>
              void navigate(`/matches/${encodeURIComponent(matchKey)}`)
            }
          >
            {tr("Back to match", "返回该场次")}
          </Button>
        </div>
      ) : activeReportId ? (
        activeReport === undefined ? (
          <Skeleton className="h-72 w-full" />
        ) : activeReport === null ? (
          <p className="text-[15px] text-muted-foreground">
            {tr("Report not found.", "未找到该报告。")}
          </p>
        ) : (
          <MatchScoutForm
            key={activeReport._id}
            eventId={event._id}
            matchKey={matchKey}
            matchLabel={matchLabel}
            report={activeReport}
            nickname={slotNickname(activeReport.teamNumber)}
            isEditMode={isEditMode}
            onDone={() => {
              if (isEditMode) void navigate(-1);
              else void navigate("/matches");
            }}
            onRelease={
              isEditMode ? undefined : () => release(activeReport._id)
            }
          />
        )
      ) : (
        <div className="space-y-6">
          <header className="space-y-4">
            <div>
              <h1 className="font-display text-[clamp(1.75rem,3vw,2.25rem)] leading-[1.1] font-bold tracking-[-0.03em] text-foreground tabular-nums">
                {matchLabel}: {tr("Choose a robot", "选择队伍")}
              </h1>
              <p className="mt-1.5 text-[13px] text-muted-foreground">
                {secondaryMode
                  ? tr(
                      "2nd-check / training mode: co-scout without blocking primary.",
                      "复核/训练模式：可多人同时记录，不影响主认领。",
                    )
                  : tr(
                      "Primary mode: one scout locks each robot.",
                      "主记录模式：每台机器人仅限一名记录员认领。",
                    )}
              </p>
            </div>

            <div
              role="group"
              aria-label={tr("Claim mode", "认领模式")}
              className="bp-segmented flex w-full sm:w-auto sm:inline-flex"
            >
              <button
                type="button"
                data-active={!secondaryMode}
                aria-pressed={!secondaryMode}
                className="bp-segmented-item px-4 text-[13px]"
                onClick={() => setSecondaryMode(false)}
              >
                {tr("Primary", "主记录")}
              </button>
              <button
                type="button"
                data-active={secondaryMode}
                aria-pressed={secondaryMode}
                className="bp-segmented-item px-4 text-[13px]"
                onClick={() => setSecondaryMode(true)}
              >
                {tr("2nd-check / Training", "复核 / 训练")}
              </button>
            </div>
          </header>

          <div className="grid gap-8 sm:grid-cols-2">
            {renderAllianceColumn(
              tr("Red alliance", "红方联盟"),
              "red",
              redSlots,
            )}
            {renderAllianceColumn(
              tr("Blue alliance", "蓝方联盟"),
              "blue",
              blueSlots,
            )}
          </div>
        </div>
      )}
    </div>
  );
}
