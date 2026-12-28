import { useMutation, useQuery } from "convex/react";
import { ArrowLeftRight, Check, Pencil, Trash2 } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { toast } from "sonner";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { MatchTrendChart } from "@/components/analytics/MatchTrendChart";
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
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import {
  TEAM_NUMBER,
  computeMatchPoints,
  formatMatchLabel,
  matchSections,
  pitFields,
  tags as gameTags,
  type CompLevel,
  type MetricValue,
  type PitFieldDescriptor,
  type TagSentiment,
} from "@/config/gameConfig";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { SummaryStats } from "../../../convex/lib/analytics";

function parseMatchLabel(
  matchKey: string,
  compLevel: CompLevel,
  matchNumber: number,
): string {
  const match = /_(?:ef|qf|sf|f)(\d+)m\d+$/i.exec(matchKey);
  return formatMatchLabel(
    compLevel,
    match ? Number(match[1]) : 1,
    matchNumber,
  );
}

function sentimentDotClass(sentiment: TagSentiment): string {
  if (sentiment === "pos") return "bg-emerald-600 dark:bg-emerald-400";
  if (sentiment === "neg") return "bg-destructive";
  return "bg-muted-foreground/60";
}

function sentimentTextClass(sentiment: TagSentiment): string {
  if (sentiment === "pos") return "text-emerald-700 dark:text-emerald-400";
  if (sentiment === "neg") return "text-destructive";
  return "text-muted-foreground";
}

function tierDotClass(tier: string): string {
  if (tier === "Tier 1") return "bg-bp-gold";
  if (tier === "Tier 2") return "bg-primary";
  if (tier === "DNP") return "bg-destructive";
  return "bg-muted-foreground/60";
}

function PhaseStatCell({
  label,
  stats,
  tr,
  className,
}: {
  label: string;
  stats: SummaryStats | null;
  tr: (en: string, zh: string) => string;
  className?: string;
}) {
  return (
    <div className={cn("py-3.5", className)}>
      <p className="text-[13px] text-muted-foreground">{label}</p>
      {stats === null ? (
        <p className="font-display mt-1 text-[clamp(1.375rem,2.4vw,1.75rem)] leading-none font-bold text-muted-foreground tabular-nums">
          -
        </p>
      ) : (
        <>
          <p className="font-display mt-1 text-[clamp(1.375rem,2.4vw,1.75rem)] leading-none font-bold text-foreground tabular-nums">
            {stats.avg}
          </p>
          <p className="mt-1.5 text-[13px] text-muted-foreground tabular-nums">
            {tr("Med", "中位")} {stats.median}, {stats.min}-{stats.max}
          </p>
          {stats.sd !== null && (
            <p className="text-[13px] text-muted-foreground tabular-nums">
              SD {stats.sd}
            </p>
          )}
        </>
      )}
    </div>
  );
}

function SimpleStatCell({
  label,
  value,
  sub,
  className,
}: {
  label: string;
  value: string | number;
  sub?: string;
  className?: string;
}) {
  return (
    <div className={cn("py-3.5", className)}>
      <p className="text-[13px] text-muted-foreground">{label}</p>
      <p className="font-display mt-1 text-[20px] leading-tight font-semibold text-foreground tabular-nums">
        {value}
      </p>
      {sub && (
        <p className="mt-0.5 text-[13px] text-muted-foreground tabular-nums">
          {sub}
        </p>
      )}
    </div>
  );
}

function formatPitValue(
  field: PitFieldDescriptor,
  value: MetricValue | undefined,
  tr: (en: string, zh: string) => string,
  localize: (label: { en: string; zh: string }) => string,
): string {
  if (value === undefined) return "-";
  if (field.type === "boolean")
    return value === true ? tr("Yes", "是") : tr("No", "否");
  if (field.type === "choice") {
    const opt = field.options?.find((o) => o.value === value);
    return opt ? localize(opt.label) : String(value);
  }
  return String(value);
}

const tagByKey = new Map(gameTags.map((t) => [t.key, t]));
const sectionLabelByKey = new Map(matchSections.map((s) => [s.key, s.label]));

export function TeamDetailDialog({
  eventId,
  teamNumber,
  onClose,
}: {
  eventId: Id<"events">;
  teamNumber: number;
  onClose: () => void;
}) {
  const { tr, localize } = useI18n();
  const navigate = useNavigate();
  const detail = useQuery(api.teams.teamDetail, { eventId, teamNumber });
  const me = useQuery(api.users.currentUser);
  const deleteReport = useMutation(api.matches.deleteReport);
  const [confirmDeleteId, setConfirmDeleteId] =
    useState<Id<"matchReports"> | null>(null);
  const [deleting, setDeleting] = useState(false);

  const isAdmin = me?.role === "admin";
  const is5515 = teamNumber === TEAM_NUMBER;

  const handleCompare = () => {
    const query =
      teamNumber === TEAM_NUMBER
        ? String(TEAM_NUMBER)
        : `${TEAM_NUMBER},${teamNumber}`;
    onClose();
    navigate(`/compare?teams=${encodeURIComponent(query)}`);
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeleteId) return;
    setDeleting(true);
    try {
      await deleteReport({ reportId: confirmDeleteId });
      toast.success(tr("Match report deleted", "已删除比赛记录"));
      setConfirmDeleteId(null);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : tr("Failed to delete report", "删除记录失败"),
      );
    } finally {
      setDeleting(false);
    }
  };

  const sortedTags = detail
    ? Object.entries(detail.stats.tagCounts).sort((a, b) => b[1] - a[1])
    : [];

  return (
    <>
      <Dialog open onOpenChange={(open) => !open && onClose()}>
        <DialogContent className="max-h-[88dvh] w-full max-w-2xl overflow-hidden bg-background p-0 sm:max-w-2xl">
          {!detail ? (
            <div className="space-y-4 p-6">
              <Skeleton className="h-10 w-56" />
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-48 w-full" />
            </div>
          ) : (
            <ScrollArea className="max-h-[88dvh]">
              <div className="space-y-7 p-5 sm:p-6">
                <DialogHeader className="gap-3 pr-8">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div
                      className={cn(
                        is5515 && "border-l-[3px] border-l-bp-gold pl-3",
                      )}
                    >
                      <DialogTitle className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                        <span
                          className={cn(
                            "font-display text-[clamp(1.75rem,3vw,2.25rem)] leading-none font-bold tracking-[-0.03em] tabular-nums",
                            is5515 ? "text-primary" : "text-foreground",
                          )}
                        >
                          {detail.team.number}
                        </span>
                        <span className="font-display text-[20px] leading-tight font-semibold tracking-[-0.02em] text-foreground">
                          {detail.team.nickname}
                        </span>
                      </DialogTitle>
                      <DialogDescription className="mt-1.5 text-[13px] text-muted-foreground">
                        {[
                          detail.team.city,
                          detail.team.stateProv,
                          detail.team.country,
                        ]
                          .filter(Boolean)
                          .join(", ") ||
                          tr("Location unavailable", "暂无地区信息")}
                      </DialogDescription>
                    </div>
                    <Button
                      variant="outline"
                      className="h-9 shrink-0 text-[13px]"
                      onClick={handleCompare}
                    >
                      <ArrowLeftRight data-icon="inline-start" />
                      {tr("Compare", "对比")}
                    </Button>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 border-y border-border py-2.5 text-[13px] tabular-nums">
                    <span>
                      <span className="text-muted-foreground">
                        {tr("Rank", "排名")}{" "}
                      </span>
                      <span className="font-semibold text-foreground">
                        {detail.team.tbaRank !== undefined
                          ? `#${detail.team.tbaRank}`
                          : "-"}
                      </span>
                      {detail.team.tbaWins !== undefined && (
                        <span className="text-muted-foreground">
                          {` (${detail.team.tbaWins}-${detail.team.tbaLosses ?? 0}-${detail.team.tbaTies ?? 0})`}
                        </span>
                      )}
                    </span>
                    <span>
                      <span className="text-muted-foreground">EPA </span>
                      <span className="font-semibold text-foreground">
                        {detail.team.epaTotal !== undefined
                          ? detail.team.epaTotal.toFixed(1)
                          : "-"}
                      </span>
                    </span>
                    {detail.tier && (
                      <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
                        <span
                          className={cn(
                            "inline-block size-1.5 rounded-full",
                            tierDotClass(detail.tier),
                          )}
                        />
                        {detail.tier}
                      </span>
                    )}
                    <span
                      className={cn(
                        "inline-flex items-center gap-1",
                        detail.pit
                          ? "font-medium text-primary"
                          : "text-muted-foreground",
                      )}
                    >
                      {detail.pit ? (
                        <>
                          <Check className="size-3.5" />
                          {tr("Pit complete", "已完成访谈")}
                        </>
                      ) : (
                        tr("Pit pending", "未访谈")
                      )}
                    </span>
                  </div>
                </DialogHeader>

                <div>
                  <div className="grid grid-cols-2 border-b border-border sm:grid-cols-4">
                    <PhaseStatCell
                      label={tr("Total pts", "总分")}
                      stats={detail.stats.totalPts}
                      tr={tr}
                      className="border-r border-b border-border pr-4 sm:border-b-0"
                    />
                    <PhaseStatCell
                      label={
                        sectionLabelByKey.has("auto")
                          ? localize(sectionLabelByKey.get("auto")!)
                          : tr("Auto", "自动")
                      }
                      stats={detail.stats.autoPts}
                      tr={tr}
                      className="border-b border-border pl-4 sm:border-r sm:border-b-0 sm:pr-4"
                    />
                    <PhaseStatCell
                      label={
                        sectionLabelByKey.has("teleop")
                          ? localize(sectionLabelByKey.get("teleop")!)
                          : tr("Teleop", "手动")
                      }
                      stats={detail.stats.teleopPts}
                      tr={tr}
                      className="border-r border-border pr-4 sm:pl-4"
                    />
                    <PhaseStatCell
                      label={
                        sectionLabelByKey.has("endgame")
                          ? localize(sectionLabelByKey.get("endgame")!)
                          : tr("Endgame", "终局")
                      }
                      stats={detail.stats.endgamePts}
                      tr={tr}
                      className="pl-4"
                    />
                  </div>

                  <div className="grid grid-cols-2 border-b border-border sm:grid-cols-4">
                    <SimpleStatCell
                      label={tr("Climb %", "爬升率")}
                      value={
                        detail.stats.climbSuccessRate !== null
                          ? `${Math.round(detail.stats.climbSuccessRate * 100)}%`
                          : "-"
                      }
                      className="border-r border-b border-border pr-4 sm:border-b-0"
                    />
                    <SimpleStatCell
                      label={tr("Driver avg", "操控均值")}
                      value={detail.stats.avgDriverRating ?? "-"}
                      className="border-b border-border pl-4 sm:border-r sm:border-b-0 sm:pr-4"
                    />
                    <SimpleStatCell
                      label={tr("Defense avg", "防守均值")}
                      value={detail.stats.avgDefenseRating ?? "-"}
                      sub={
                        detail.stats.defensePlayRate !== null &&
                        detail.stats.defensePlayRate > 0
                          ? `${Math.round(detail.stats.defensePlayRate * 100)}% ${tr("played", "场次")}`
                          : undefined
                      }
                      className="border-r border-border pr-4 sm:pl-4"
                    />
                    <SimpleStatCell
                      label={tr("Matches", "已记录场次")}
                      value={detail.stats.scoutedMatchCount}
                      sub={
                        detail.stats.rawReportCount !==
                        detail.stats.scoutedMatchCount
                          ? `${detail.stats.rawReportCount} ${tr("reports", "份记录")}`
                          : undefined
                      }
                      className="pl-4"
                    />
                  </div>
                </div>

                <section className="space-y-3">
                  <h3 className="bp-section-title text-foreground">
                    {tr("Match trend", "得分趋势")}
                  </h3>
                  <MatchTrendChart
                    data={detail.stats.matchHistory}
                    median={detail.stats.totalPts?.median ?? null}
                  />
                </section>

                {sortedTags.length > 0 && (
                  <section className="space-y-2.5">
                    <h3 className="bp-section-title text-foreground">
                      {tr("Observed tags", "观察标签")}
                    </h3>
                    <div className="flex flex-wrap gap-x-5 gap-y-2 border-y border-border py-3 text-[13px]">
                      {sortedTags.map(([key, count]) => {
                        const descriptor = tagByKey.get(key);
                        const sentiment = descriptor?.sentiment ?? "neutral";
                        return (
                          <span
                            key={key}
                            className="inline-flex items-center gap-1.5 tabular-nums"
                          >
                            <span
                              className={cn(
                                "inline-block size-1.5 shrink-0 rounded-full",
                                sentimentDotClass(sentiment),
                              )}
                            />
                            <span
                              className={cn(
                                "font-medium",
                                sentimentTextClass(sentiment),
                              )}
                            >
                              {descriptor ? localize(descriptor.label) : key}
                            </span>
                            <span className="text-muted-foreground">
                              ×{count}
                            </span>
                          </span>
                        );
                      })}
                    </div>
                  </section>
                )}

                <section className="space-y-3">
                  <h3 className="bp-section-title text-foreground">
                    {tr("Pit scouting", "维修区访谈")}
                  </h3>
                  {detail.pit === null ? (
                    <p className="text-[15px] text-muted-foreground">
                      {tr("Not pit scouted yet.", "尚未完成维修区访谈。")}
                    </p>
                  ) : (
                    <div className="space-y-4">
                      {detail.pit.photoUrl && (
                        <img
                          src={detail.pit.photoUrl}
                          alt={`Team ${teamNumber} robot`}
                          className="max-h-64 w-full rounded-lg object-cover"
                        />
                      )}
                      <dl className="grid grid-cols-1 border-t border-border sm:grid-cols-2 sm:gap-x-8">
                        {pitFields.map((field) => (
                          <div
                            key={field.key}
                            className="flex items-baseline justify-between gap-4 border-b border-border py-2.5 text-[13px]"
                          >
                            <dt className="text-muted-foreground">
                              {localize(field.label)}
                            </dt>
                            <dd className="text-right font-medium text-foreground tabular-nums">
                              {formatPitValue(
                                field,
                                detail.pit?.answers[field.key],
                                tr,
                                localize,
                              )}
                            </dd>
                          </div>
                        ))}
                      </dl>
                      {detail.pit.notes && (
                        <p className="max-w-[65ch] border-l-2 border-l-border pl-3.5 text-[15px] leading-relaxed text-muted-foreground">
                          {detail.pit.notes}
                        </p>
                      )}
                    </div>
                  )}
                </section>

                {detail.superNotes.length > 0 && (
                  <section className="space-y-3">
                    <h3 className="bp-section-title text-foreground">
                      {tr("Super-scout notes", "高级观察笔记")}
                    </h3>
                    <div className="divide-y divide-border border-y border-border">
                      {detail.superNotes.map((note) => {
                        const matchCode = note.matchKey
                          .split("_")
                          .pop()
                          ?.toUpperCase();
                        const allianceMeta =
                          note.alliance === "red"
                            ? {
                                label: tr("Red alliance", "红方"),
                                textClass: "text-alliance-red",
                                dotClass: "bg-alliance-red",
                              }
                            : note.alliance === "blue"
                              ? {
                                  label: tr("Blue alliance", "蓝方"),
                                  textClass: "text-alliance-blue",
                                  dotClass: "bg-alliance-blue",
                                }
                              : {
                                  label: tr("Overall", "全局"),
                                  textClass: "text-foreground",
                                  dotClass: "bg-muted-foreground",
                                };
                        return (
                          <div key={note._id} className="py-3.5">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
                              <div className="flex items-center gap-2.5">
                                <span
                                  className={cn(
                                    "inline-flex items-center gap-1.5 font-medium",
                                    allianceMeta.textClass,
                                  )}
                                >
                                  <span
                                    className={cn(
                                      "inline-block size-2 rounded-full",
                                      allianceMeta.dotClass,
                                    )}
                                  />
                                  {allianceMeta.label}
                                </span>
                                {matchCode && (
                                  <span className="font-medium text-foreground tabular-nums">
                                    {matchCode}
                                  </span>
                                )}
                              </div>
                              <span className="text-muted-foreground">
                                {note.authorName}
                              </span>
                            </div>
                            <p className="mt-1.5 max-w-[65ch] text-[15px] leading-relaxed text-foreground/90">
                              {note.notes}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}

                <section className="space-y-3">
                  <h3 className="bp-section-title text-foreground">
                    {tr("Match reports", "比赛记录")}
                  </h3>
                  {detail.reports.length === 0 ? (
                    <p className="text-[15px] text-muted-foreground">
                      {tr("No submitted reports.", "暂无已提交记录。")}
                    </p>
                  ) : (
                    <div className="divide-y divide-border border-y border-border">
                      {detail.reports.map((r) => {
                        const pts = computeMatchPoints(r.metrics);
                        const label = parseMatchLabel(
                          r.matchKey,
                          r.compLevel,
                          r.matchNumber,
                        );
                        return (
                          <div key={r._id} className="space-y-1.5 py-3.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                                <span
                                  className={cn(
                                    "inline-block size-2 rounded-full",
                                    r.alliance === "red"
                                      ? "bg-alliance-red"
                                      : "bg-alliance-blue",
                                  )}
                                />
                                <span className="font-display text-[15px] font-bold text-foreground tabular-nums">
                                  {label}
                                </span>
                                <span className="text-[13px] text-muted-foreground">
                                  {r.claimRole === "primary"
                                    ? tr("Primary", "主记录")
                                    : tr("Secondary", "复核")}
                                </span>
                                <span className="text-[13px] text-muted-foreground">
                                  {tr("by", "记录员")} {r.scoutName}
                                </span>
                              </div>
                              {isAdmin && (
                                <div className="flex items-center gap-1">
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="size-8"
                                    nativeButton={false}
                                    render={
                                      <Link
                                        to={`/matches/${encodeURIComponent(r.matchKey)}?edit=${r._id}`}
                                        onClick={onClose}
                                      />
                                    }
                                    aria-label={tr("Edit report", "编辑记录")}
                                  >
                                    <Pencil />
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="size-8 text-destructive hover:bg-destructive/10 hover:text-destructive"
                                    onClick={() => setConfirmDeleteId(r._id)}
                                    aria-label={tr("Delete report", "删除记录")}
                                  >
                                    <Trash2 />
                                  </Button>
                                </div>
                              )}
                            </div>

                            <p className="text-[13px] text-muted-foreground tabular-nums">
                              <strong className="font-semibold text-foreground">
                                {pts.total} {tr("pts", "分")}
                              </strong>
                              {` (${tr("Auto", "自动")} ${pts.auto}, ${tr("Teleop", "手动")} ${pts.teleop}, ${tr("Endgame", "终局")} ${pts.endgame}), ${tr("Driver", "操控")} ${r.driverRating}/10`}
                              {r.playedDefense &&
                                r.defenseRating !== undefined &&
                                `, ${tr("Defense", "防守")} ${r.defenseRating}/10`}
                            </p>

                            {r.tags.length > 0 && (
                              <div className="flex flex-wrap gap-x-3.5 gap-y-1 pt-0.5 text-[13px]">
                                {r.tags.map((key) => {
                                  const descriptor = tagByKey.get(key);
                                  const sentiment =
                                    descriptor?.sentiment ?? "neutral";
                                  return (
                                    <span
                                      key={key}
                                      className="inline-flex items-center gap-1.5"
                                    >
                                      <span
                                        className={cn(
                                          "inline-block size-1.5 shrink-0 rounded-full",
                                          sentimentDotClass(sentiment),
                                        )}
                                      />
                                      <span
                                        className={sentimentTextClass(
                                          sentiment,
                                        )}
                                      >
                                        {descriptor
                                          ? localize(descriptor.label)
                                          : key}
                                      </span>
                                    </span>
                                  );
                                })}
                              </div>
                            )}

                            {(r.autoNotes || r.teleopNotes || r.endgameNotes) && (
                              <p className="max-w-[65ch] text-[13px] leading-relaxed text-muted-foreground">
                                {[r.autoNotes, r.teleopNotes, r.endgameNotes]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              </div>
            </ScrollArea>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={confirmDeleteId !== null}
        onOpenChange={(open) => !open && !deleting && setConfirmDeleteId(null)}
      >
        <AlertDialogContent className="bg-background sm:max-w-sm">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display text-[20px] font-semibold tracking-[-0.02em]">
              {tr("Delete match report?", "确认删除记录？")}
            </AlertDialogTitle>
            <AlertDialogDescription className="text-[15px] text-muted-foreground">
              {tr(
                "This permanently removes the submitted scouting report and updates team stats.",
                "此操作将永久删除该条比赛记录，并重新计算队伍数据。",
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              className="h-9 text-[13px]"
              disabled={deleting}
            >
              {tr("Cancel", "取消")}
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              className="h-9 text-[13px]"
              disabled={deleting}
              onClick={() => void handleConfirmDelete()}
            >
              {deleting ? tr("Deleting...", "删除中...") : tr("Delete", "删除")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
