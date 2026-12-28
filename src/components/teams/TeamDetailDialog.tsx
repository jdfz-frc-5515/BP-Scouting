import { useMutation, useQuery } from "convex/react";
import { ArrowLeftRight, Pencil, Trash2 } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { toast } from "sonner";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { MatchTrendChart } from "@/components/analytics/MatchTrendChart";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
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
  return formatMatchLabel(compLevel, match ? Number(match[1]) : 1, matchNumber);
}

function sentimentBadgeClass(sentiment: TagSentiment): string {
  if (sentiment === "pos") {
    return "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300";
  }
  if (sentiment === "neg") {
    return "border-destructive/30 bg-destructive/10 text-destructive";
  }
  return "border-border bg-secondary text-secondary-foreground";
}

function PhaseStatTile({
  label,
  stats,
  tr,
}: {
  label: string;
  stats: SummaryStats | null;
  tr: (en: string, zh: string) => string;
}) {
  return (
    <div className="rounded-lg border bg-card p-2.5">
      <p className="text-[11px] font-medium text-muted-foreground">{label}</p>
      {stats === null ? (
        <p className="mt-1 text-lg font-bold tabular-nums text-muted-foreground">
          —
        </p>
      ) : (
        <>
          <div className="mt-0.5 flex items-baseline gap-1.5">
            <span className="text-lg font-bold tabular-nums">{stats.avg}</span>
            <span className="text-[11px] tabular-nums text-muted-foreground">
              {tr("med", "中位")} {stats.median}
            </span>
          </div>
          <p className="mt-0.5 text-[11px] tabular-nums text-muted-foreground">
            {stats.min}–{stats.max}
            {stats.sd !== null && ` · SD ${stats.sd}`}
          </p>
        </>
      )}
    </div>
  );
}

function SimpleStatTile({
  label,
  value,
  sub,
}: {
  label: string;
  value: string | number;
  sub?: string;
}) {
  return (
    <div className="rounded-lg border bg-card p-2.5 text-center">
      <p className="text-lg font-bold tabular-nums">{value}</p>
      <p className="text-[11px] text-muted-foreground">{label}</p>
      {sub && <p className="text-[10px] tabular-nums text-muted-foreground">{sub}</p>}
    </div>
  );
}

function formatPitValue(
  field: PitFieldDescriptor,
  value: MetricValue | undefined,
  tr: (en: string, zh: string) => string,
  localize: (label: { en: string; zh: string }) => string,
): string {
  if (value === undefined) return "—";
  if (field.type === "boolean") return value === true ? tr("Yes", "是") : tr("No", "否");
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
        <DialogContent className="max-h-[88dvh] w-full max-w-2xl overflow-hidden p-0 sm:max-w-2xl">
          {!detail ? (
            <div className="space-y-3 p-6">
              <Skeleton className="h-8 w-56" />
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-44 w-full" />
            </div>
          ) : (
            <ScrollArea className="max-h-[88dvh]">
              <div className="space-y-5 p-5 sm:p-6">
                <DialogHeader className="gap-2 pr-8">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <DialogTitle
                        className={cn(
                          "flex items-center gap-2 text-xl font-bold",
                          is5515 && "text-bp-blue",
                        )}
                      >
                        <span className="tabular-nums">{detail.team.number}</span>
                        <span>· {detail.team.nickname}</span>
                      </DialogTitle>
                      <DialogDescription className="mt-1">
                        {[
                          detail.team.city,
                          detail.team.stateProv,
                          detail.team.country,
                        ]
                          .filter(Boolean)
                          .join(", ") || tr("Location unavailable", "暂无地区信息")}
                      </DialogDescription>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleCompare}
                    >
                      <ArrowLeftRight data-icon="inline-start" />
                      {tr("Compare", "对比")}
                    </Button>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    {detail.team.tbaRank !== undefined && (
                      <Badge variant="secondary" className="tabular-nums">
                        {tr("Rank", "排名")} #{detail.team.tbaRank}
                        {detail.team.tbaWins !== undefined &&
                          ` (${detail.team.tbaWins}-${detail.team.tbaLosses ?? 0}-${detail.team.tbaTies ?? 0})`}
                      </Badge>
                    )}
                    {detail.team.epaTotal !== undefined && (
                      <Badge className="bg-bp-navy text-white tabular-nums dark:bg-bp-blue">
                        EPA {detail.team.epaTotal.toFixed(1)}
                      </Badge>
                    )}
                    {detail.tier && (
                      <Badge variant="outline" className="border-bp-gold/60 bg-bp-gold/15 text-foreground">
                        {detail.tier}
                      </Badge>
                    )}
                    <Badge variant={detail.pit ? "default" : "outline"}>
                      {detail.pit ? tr("Pit ✓", "已访谈 ✓") : tr("No pit", "未访谈")}
                    </Badge>
                  </div>
                </DialogHeader>

                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <PhaseStatTile
                    label={tr("Total Pts", "总分")}
                    stats={detail.stats.totalPts}
                    tr={tr}
                  />
                  <PhaseStatTile
                    label={
                      sectionLabelByKey.has("auto")
                        ? localize(sectionLabelByKey.get("auto")!)
                        : tr("Auto", "自动")
                    }
                    stats={detail.stats.autoPts}
                    tr={tr}
                  />
                  <PhaseStatTile
                    label={
                      sectionLabelByKey.has("teleop")
                        ? localize(sectionLabelByKey.get("teleop")!)
                        : tr("Teleop", "手动")
                    }
                    stats={detail.stats.teleopPts}
                    tr={tr}
                  />
                  <PhaseStatTile
                    label={
                      sectionLabelByKey.has("endgame")
                        ? localize(sectionLabelByKey.get("endgame")!)
                        : tr("Endgame", "终局")
                    }
                    stats={detail.stats.endgamePts}
                    tr={tr}
                  />
                </div>

                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <SimpleStatTile
                    label={tr("Climb %", "爬升率")}
                    value={
                      detail.stats.climbSuccessRate !== null
                        ? `${Math.round(detail.stats.climbSuccessRate * 100)}%`
                        : "—"
                    }
                  />
                  <SimpleStatTile
                    label={tr("Driver Avg", "操控均值")}
                    value={detail.stats.avgDriverRating ?? "—"}
                  />
                  <SimpleStatTile
                    label={tr("Defense Avg", "防守均值")}
                    value={detail.stats.avgDefenseRating ?? "—"}
                    sub={
                      detail.stats.defensePlayRate !== null &&
                      detail.stats.defensePlayRate > 0
                        ? `${Math.round(detail.stats.defensePlayRate * 100)}% ${tr("played", "场次")}`
                        : undefined
                    }
                  />
                  <SimpleStatTile
                    label={tr("Matches", "已记录场次")}
                    value={detail.stats.scoutedMatchCount}
                    sub={
                      detail.stats.rawReportCount !==
                      detail.stats.scoutedMatchCount
                        ? `${detail.stats.rawReportCount} ${tr("reports", "份记录")}`
                        : undefined
                    }
                  />
                </div>

                <div className="space-y-2">
                  <h3 className="text-sm font-semibold">
                    {tr("Match Trend", "得分趋势")}
                  </h3>
                  <MatchTrendChart
                    data={detail.stats.matchHistory}
                    median={detail.stats.totalPts?.median ?? null}
                  />
                </div>

                {sortedTags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {sortedTags.map(([key, count]) => {
                      const descriptor = tagByKey.get(key);
                      return (
                        <Badge
                          key={key}
                          variant="outline"
                          className={cn(
                            "tabular-nums",
                            sentimentBadgeClass(descriptor?.sentiment ?? "neutral"),
                          )}
                        >
                          {descriptor ? localize(descriptor.label) : key} ×{count}
                        </Badge>
                      );
                    })}
                  </div>
                )}

                <Separator />

                <div className="space-y-2">
                  <h3 className="text-sm font-semibold">
                    {tr("Pit Scouting", "维修区访谈")}
                  </h3>
                  {detail.pit === null ? (
                    <p className="text-sm text-muted-foreground">
                      {tr("Not pit scouted yet.", "尚未完成维修区访谈。")}
                    </p>
                  ) : (
                    <div className="space-y-2.5 text-sm">
                      {detail.pit.photoUrl && (
                        <img
                          src={detail.pit.photoUrl}
                          alt={`Team ${teamNumber} robot`}
                          className="max-h-60 w-full rounded-lg border object-cover"
                        />
                      )}
                      <div className="flex flex-wrap gap-1.5">
                        {pitFields.map((field) => (
                          <Badge key={field.key} variant="secondary">
                            <span className="text-muted-foreground">
                              {localize(field.label)}:
                            </span>{" "}
                            {formatPitValue(
                              field,
                              detail.pit?.answers[field.key],
                              tr,
                              localize,
                            )}
                          </Badge>
                        ))}
                      </div>
                      {detail.pit.notes && (
                        <p className="rounded-md bg-muted/60 px-3 py-2 text-muted-foreground">
                          {detail.pit.notes}
                        </p>
                      )}
                    </div>
                  )}
                </div>

                {detail.superNotes.length > 0 && (
                  <>
                    <Separator />
                    <div className="space-y-2">
                      <h3 className="text-sm font-semibold">
                        {tr("Super-Scout Notes", "高级观察笔记")}
                      </h3>
                      <div className="space-y-2">
                        {detail.superNotes.map((note) => (
                          <div
                            key={note._id}
                            className="rounded-lg border bg-card p-3 text-sm"
                          >
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <div className="flex items-center gap-1.5">
                                <Badge variant="outline" className="uppercase">
                                  {note.alliance}
                                </Badge>
                                <span className="font-mono text-muted-foreground">
                                  {note.matchKey.split("_").pop()?.toUpperCase()}
                                </span>
                              </div>
                              <span className="text-muted-foreground">
                                {note.authorName}
                              </span>
                            </div>
                            <p className="mt-1.5 text-muted-foreground">
                              {note.notes}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  </>
                )}

                <Separator />

                <div className="space-y-2">
                  <h3 className="text-sm font-semibold">
                    {tr("Match Reports", "比赛记录")}
                  </h3>
                  {detail.reports.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      {tr("No submitted reports.", "暂无已提交记录。")}
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {detail.reports.map((r) => {
                        const pts = computeMatchPoints(r.metrics);
                        const label = parseMatchLabel(
                          r.matchKey,
                          r.compLevel,
                          r.matchNumber,
                        );
                        return (
                          <div
                            key={r._id}
                            className="rounded-lg border bg-card p-3 text-sm"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={cn(
                                    "inline-block size-2 rounded-full",
                                    r.alliance === "red"
                                      ? "bg-red-500"
                                      : "bg-blue-500",
                                  )}
                                />
                                <span className="font-semibold tabular-nums">
                                  {label}
                                </span>
                                <Badge
                                  variant={
                                    r.claimRole === "primary"
                                      ? "secondary"
                                      : "outline"
                                  }
                                  className="text-[10px]"
                                >
                                  {r.claimRole === "primary"
                                    ? tr("Primary", "主记录")
                                    : tr("Secondary", "复核")}
                                </Badge>
                                <span className="text-xs text-muted-foreground">
                                  {tr("by", "记录员")} {r.scoutName}
                                </span>
                              </div>
                              {isAdmin && (
                                <div className="flex items-center gap-1">
                                  <Button
                                    variant="ghost"
                                    size="icon-xs"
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
                                    size="icon-xs"
                                    className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                                    onClick={() => setConfirmDeleteId(r._id)}
                                    aria-label={tr("Delete report", "删除记录")}
                                  >
                                    <Trash2 />
                                  </Button>
                                </div>
                              )}
                            </div>

                            <p className="mt-1.5 tabular-nums text-muted-foreground">
                              <strong className="text-foreground">
                                {pts.total} {tr("pts", "分")}
                              </strong>{" "}
                              ({tr("Auto", "自动")} {pts.auto} ·{" "}
                              {tr("Teleop", "手动")} {pts.teleop} ·{" "}
                              {tr("End", "终局")} {pts.endgame}) ·{" "}
                              {tr("Driver", "操控")} {r.driverRating}/10
                              {r.playedDefense &&
                                r.defenseRating !== undefined &&
                                ` · ${tr("Defense", "防守")} ${r.defenseRating}/10`}
                            </p>

                            {r.tags.length > 0 && (
                              <div className="mt-1.5 flex flex-wrap gap-1">
                                {r.tags.map((key) => {
                                  const descriptor = tagByKey.get(key);
                                  return (
                                    <Badge
                                      key={key}
                                      variant="outline"
                                      className={cn(
                                        "text-[11px]",
                                        sentimentBadgeClass(
                                          descriptor?.sentiment ?? "neutral",
                                        ),
                                      )}
                                    >
                                      {descriptor
                                        ? localize(descriptor.label)
                                        : key}
                                    </Badge>
                                  );
                                })}
                              </div>
                            )}

                            {(r.autoNotes || r.teleopNotes) && (
                              <p className="mt-1.5 text-xs text-muted-foreground">
                                {[r.autoNotes, r.teleopNotes]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </ScrollArea>
          )}
        </DialogContent>
      </Dialog>

      <Dialog
        open={confirmDeleteId !== null}
        onOpenChange={(open) => !open && !deleting && setConfirmDeleteId(null)}
      >
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{tr("Delete match report?", "确认删除记录？")}</DialogTitle>
            <DialogDescription>
              {tr(
                "This permanently removes the submitted scouting report and updates team stats.",
                "此操作将永久删除该条比赛记录，并重新计算队伍数据。",
              )}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              disabled={deleting}
              onClick={() => setConfirmDeleteId(null)}
            >
              {tr("Cancel", "取消")}
            </Button>
            <Button
              variant="destructive"
              disabled={deleting}
              onClick={() => void handleConfirmDelete()}
            >
              {deleting ? tr("Deleting…", "删除中…") : tr("Delete", "删除")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
