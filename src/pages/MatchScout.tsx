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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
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
          "Offline — report queued for auto-sync",
          "网络断开 — 报告已加入队列，联网后自动同步",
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
            "Offline — report queued for auto-sync",
            "网络断开 — 报告已加入队列，联网后自动同步",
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
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-lg font-bold">
              {matchLabel} ·{" "}
              <span
                className={cn(
                  "tabular-nums",
                  report.alliance === "red"
                    ? "text-red-600 dark:text-red-400"
                    : "text-blue-600 dark:text-blue-400",
                )}
              >
                {report.teamNumber}
              </span>
            </h1>
            {report.claimRole === "secondary" && (
              <Badge variant="outline">
                {tr("2nd-check", "复核/训练")}
              </Badge>
            )}
            {isEditMode && (
              <Badge variant="secondary">{tr("Editing", "管理员编辑")}</Badge>
            )}
          </div>
          {nickname && (
            <p className="text-sm text-muted-foreground">{nickname}</p>
          )}
        </div>
        {isEditMode ? (
          <Button type="button" variant="ghost" size="sm" onClick={onDone}>
            {tr("Cancel", "取消")}
          </Button>
        ) : (
          onRelease && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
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
      </div>

      {fromDraft && !isEditMode && (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-bp-gold/50 bg-bp-gold/10 px-3 py-2 text-xs">
          <span>
            {tr("Draft restored from this device.", "已恢复本机暂存草稿。")}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-xs"
            onClick={resetToServer}
          >
            {tr("Reset", "重置")}
          </Button>
        </div>
      )}

      <div className="grid grid-cols-4 gap-1.5 rounded-lg border bg-muted/40 p-2 text-center text-xs tabular-nums">
        <div>
          <p className="text-muted-foreground">{tr("Auto", "自动")}</p>
          <p className="font-semibold">{points.auto}</p>
        </div>
        <div>
          <p className="text-muted-foreground">{tr("Teleop", "手动")}</p>
          <p className="font-semibold">{points.teleop}</p>
        </div>
        <div>
          <p className="text-muted-foreground">{tr("End", "终局")}</p>
          <p className="font-semibold">{points.endgame}</p>
        </div>
        <div>
          <p className="text-muted-foreground">{tr("Total", "总分")}</p>
          <p className="font-bold text-primary">{points.total}</p>
        </div>
      </div>

      {matchSections.map((section, idx) => (
        <div key={section.key} className="space-y-5">
          {idx > 0 && <Separator />}
          <section className="space-y-3">
            <h2 className="font-semibold">{localize(section.label)}</h2>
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
                placeholder={tr("Auto notes", "自动阶段备注")}
                value={autoNotes}
                onChange={(e) => setAutoNotes(e.target.value)}
              />
            )}
            {section.key === "teleop" && (
              <>
                <label className="flex min-h-12 cursor-pointer items-center justify-between rounded-lg border px-3 py-2.5">
                  <span className="text-sm font-medium">
                    {tr("Played defense", "参与防守")}
                  </span>
                  <Switch
                    checked={playedDefense}
                    onCheckedChange={setPlayedDefense}
                  />
                </label>
                <Textarea
                  placeholder={tr("Teleop notes", "手动阶段备注")}
                  value={teleopNotes}
                  onChange={(e) => setTeleopNotes(e.target.value)}
                />
              </>
            )}
          </section>
        </div>
      ))}

      <Separator />

      <section className="space-y-3">
        <h2 className="font-semibold">{tr("Ratings & tags", "评分与标签")}</h2>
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
        <div className="space-y-1.5">
          <Label className="text-sm">{tr("Tags", "标签")}</Label>
          <div className="flex flex-wrap gap-1.5">
            {gameTags.map((tag) => {
              const active = selectedTags.includes(tag.key);
              return (
                <Badge
                  key={tag.key}
                  variant={active ? "default" : "outline"}
                  className={cn(
                    "cursor-pointer px-3 py-1.5 text-sm",
                    active &&
                      tag.sentiment === "neg" &&
                      "bg-destructive text-white hover:bg-destructive/90",
                    active &&
                      tag.sentiment === "pos" &&
                      "bg-emerald-600 text-white hover:bg-emerald-700",
                  )}
                  onClick={() =>
                    setSelectedTags((prev) =>
                      active
                        ? prev.filter((t) => t !== tag.key)
                        : [...prev, tag.key],
                    )
                  }
                >
                  {localize(tag.label)}
                </Badge>
              );
            })}
          </div>
        </div>
      </section>

      <Button
        type="button"
        className="h-12 w-full text-base"
        disabled={busy}
        onClick={() => void submit()}
      >
        {busy
          ? tr("Submitting…", "提交中…")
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
      <p className="text-muted-foreground">
        {tr("No active event.", "当前无激活赛事。")}
      </p>
    );
  }
  if (!event || board === undefined || me === undefined) {
    return <Skeleton className="h-60 w-full" />;
  }
  if (board === null) {
    return (
      <div className="mx-auto max-w-md space-y-3">
        <p className="text-sm text-muted-foreground">
          {tr("Match not found.", "未找到该场次。")}
        </p>
        <Button
          nativeButton={false}
          variant="outline"
          size="sm"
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

  return (
    <div className="mx-auto max-w-md space-y-4">
      <div className="flex items-center justify-between gap-2">
        <Button
          nativeButton={false}
          variant="ghost"
          size="sm"
          className="gap-1 px-2"
          render={<Link to="/matches" />}
        >
          <ArrowLeft className="size-4" />
          {tr("Matches", "赛程")}
        </Button>
        <div className="flex gap-1 rounded-lg border bg-muted/40 p-1">
          <Button
            type="button"
            size="sm"
            variant={tab === "scout" ? "default" : "ghost"}
            className="h-7 gap-1 px-2.5 text-xs"
            onClick={() => setTab("scout")}
          >
            <ClipboardList className="size-3.5" />
            {tr("Scout", "记录")}
          </Button>
          <Button
            type="button"
            size="sm"
            variant={tab === "super" ? "default" : "ghost"}
            className="h-7 gap-1 px-2.5 text-xs"
            onClick={() => setTab("super")}
          >
            <StickyNote className="size-3.5" />
            {tr("Super Notes", "观察笔记")}
          </Button>
        </div>
      </div>

      {tab === "super" ? (
        <SuperNotesPanel
          eventId={event._id}
          matchKey={matchKey}
          redTeams={board.match.redTeams}
          blueTeams={board.match.blueTeams}
          matchLabel={matchLabel}
        />
      ) : isEditMode && !isAdmin ? (
        <div className="space-y-2 rounded-lg border p-4 text-sm">
          <p className="font-medium text-destructive">
            {tr(
              "Only admins can edit submitted reports.",
              "仅管理员可编辑已提交的报告。",
            )}
          </p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void navigate(`/matches/${encodeURIComponent(matchKey)}`)}
          >
            {tr("Back to match", "返回该场次")}
          </Button>
        </div>
      ) : activeReportId ? (
        activeReport === undefined ? (
          <Skeleton className="h-72 w-full" />
        ) : activeReport === null ? (
          <p className="text-sm text-muted-foreground">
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
        <div className="space-y-4">
          <div>
            <h1 className="text-lg font-bold">
              {matchLabel} · {tr("pick a robot", "选择队伍")}
            </h1>
            <p className="text-sm text-muted-foreground">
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

          <label className="flex cursor-pointer items-center justify-between rounded-lg border bg-card px-3 py-2.5">
            <div>
              <p className="text-sm font-medium">
                {tr("2nd-check / Training mode", "复核 / 训练模式")}
              </p>
              <p className="text-xs text-muted-foreground">
                {tr("Save as secondary report", "作为辅助复核报告提交")}
              </p>
            </div>
            <Switch
              checked={secondaryMode}
              onCheckedChange={setSecondaryMode}
            />
          </label>

          <div className="grid grid-cols-2 gap-2.5">
            {board.slots.map((s) => {
              const primary = s.primaryReport;
              const is5515 = s.teamNumber === TEAM_NUMBER;
              const alreadyMineSubmitted = s.myReport?.status === "submitted";
              const canClaimPrimary = !primary && !alreadyMineSubmitted;
              const canClaimSecondary = !alreadyMineSubmitted;
              const canClaim = secondaryMode
                ? canClaimSecondary
                : canClaimPrimary;

              const stuckClaims = [
                ...(primary && primary.status === "claimed" ? [primary] : []),
                ...s.secondaryReports.filter((r) => r.status === "claimed"),
              ];

              return (
                <div
                  key={s.teamNumber}
                  className={cn(
                    "flex flex-col gap-1.5 rounded-xl border bg-card p-2",
                    s.alliance === "red"
                      ? "border-red-500/45"
                      : "border-blue-500/45",
                    is5515 && "ring-2 ring-bp-gold/70",
                  )}
                >
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={busy || !canClaim}
                    onClick={() => void claim(s.teamNumber)}
                    className="flex h-auto min-h-20 w-full flex-col items-center justify-center gap-0.5 px-1.5 py-2 whitespace-normal disabled:opacity-75"
                  >
                    <span className="flex items-center gap-1 text-lg font-bold tabular-nums">
                      {s.teamNumber}
                      {is5515 && (
                        <Badge className="h-4 px-1 text-[10px]">5515</Badge>
                      )}
                    </span>
                    {s.nickname && (
                      <span className="max-w-full truncate text-xs text-muted-foreground">
                        {s.nickname}
                      </span>
                    )}
                    <span className="text-[11px] font-medium text-muted-foreground">
                      {alreadyMineSubmitted
                        ? tr("Submitted by you", "你已提交")
                        : !primary
                          ? tr("Primary: Open", "主认领：空闲")
                          : `${primary.status === "submitted" ? tr("Done", "已交") : tr("Claimed", "已占")} · ${primary.scoutName}`}
                    </span>
                  </Button>

                  {s.secondaryReports.length > 0 && (
                    <div className="space-y-0.5 border-t pt-1 text-[11px] text-muted-foreground">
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
                  )}

                  {isAdmin && stuckClaims.length > 0 && (
                    <div className="flex flex-col gap-1 border-t pt-1">
                      {stuckClaims.map((claimDoc) => (
                        <Button
                          key={claimDoc._id}
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={busy}
                          className="h-7 text-xs"
                          onClick={() => void release(claimDoc._id)}
                        >
                          {tr("Release", "释放")} {claimDoc.scoutName}
                        </Button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
