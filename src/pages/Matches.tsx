import { useQuery } from "convex/react";
import { ArrowRight, Star, StickyNote, TrendingUp } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { api } from "../../convex/_generated/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  TEAM_NUMBER,
  formatMatchLabel,
  type CompLevel,
} from "@/config/gameConfig";
import { useI18n } from "@/lib/i18n";
import { useActiveEvent } from "@/lib/useActiveEvent";
import { cn } from "@/lib/utils";

type MatchFilter = "all" | "5515" | "pr" | "qm" | "playoffs";

function isPlayoff(compLevel: CompLevel): boolean {
  return (
    compLevel === "ef" ||
    compLevel === "qf" ||
    compLevel === "sf" ||
    compLevel === "f"
  );
}

export function Matches() {
  const { tr } = useI18n();
  const event = useActiveEvent();
  const matches = useQuery(
    api.matches.listMatches,
    event ? { eventId: event._id } : "skip",
  );
  const [filter, setFilter] = useState<MatchFilter>("all");

  if (event === null) {
    return (
      <p className="text-muted-foreground">
        {tr("No active event.", "当前无激活赛事。")}
      </p>
    );
  }
  if (!matches) return <Skeleton className="h-60 w-full" />;

  const team5515Matches = matches.filter((m) => m.hasTeam5515);
  const nextUnscouted = matches.find((m) => m.primarySubmittedCount < 6);
  const filtered = matches.filter((m) => {
    if (filter === "5515") return m.hasTeam5515;
    if (filter === "pr") return m.compLevel === "pr";
    if (filter === "qm") return m.compLevel === "qm";
    if (filter === "playoffs") return isPlayoff(m.compLevel);
    return true;
  });

  const tabs: { key: MatchFilter; label: string }[] = [
    { key: "all", label: `${tr("All", "全部")} (${matches.length})` },
    { key: "5515", label: `${TEAM_NUMBER} (${team5515Matches.length})` },
    { key: "pr", label: tr("Practice", "练习赛") },
    { key: "qm", label: tr("Quals", "资格赛") },
    { key: "playoffs", label: tr("Playoffs", "淘汰赛") },
  ];

  const renderTeamList = (teams: number[], alliance: "red" | "blue") => (
    <span
      className={cn(
        "flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums",
        alliance === "red"
          ? "text-red-600 dark:text-red-400"
          : "text-blue-600 dark:text-blue-400",
      )}
    >
      {teams.map((t) => (
        <span
          key={t}
          className={cn(
            t === TEAM_NUMBER &&
              "rounded bg-bp-gold/25 px-1 font-bold text-foreground ring-1 ring-bp-gold/60",
          )}
        >
          {t}
        </span>
      ))}
    </span>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold">{tr("Match scouting", "比赛记录")}</h1>
          <p className="text-sm text-muted-foreground">
            {tr(
              "Pick a match, claim a robot, scout it.",
              "选择场次，认领队伍并开始记录。",
            )}
          </p>
        </div>
        {nextUnscouted && (
          <Button
            nativeButton={false}
            size="sm"
            className="gap-1.5"
            render={
              <Link
                to={`/matches/${encodeURIComponent(nextUnscouted.matchKey)}`}
              />
            }
          >
            {tr("Next Un-Scouted", "下一场待记")}:{" "}
            {formatMatchLabel(
              nextUnscouted.compLevel,
              nextUnscouted.setNumber,
              nextUnscouted.matchNumber,
            )}
            <ArrowRight className="size-3.5" />
          </Button>
        )}
      </div>

      {team5515Matches.length > 0 && (
        <Card className="border-bp-gold/60 bg-bp-gold/10 py-3">
          <CardContent className="space-y-2 px-4">
            <div className="flex items-center gap-1.5 text-sm font-semibold">
              <Star className="size-4 fill-bp-gold text-amber-600 dark:text-bp-gold" />
              {tr(`Team ${TEAM_NUMBER} matches`, `Team ${TEAM_NUMBER} 场次`)}
            </div>
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {team5515Matches.map((m) => {
                const label = formatMatchLabel(
                  m.compLevel,
                  m.setNumber,
                  m.matchNumber,
                );
                const played =
                  m.redScore !== undefined && m.blueScore !== undefined;
                const isRed = m.redTeams.includes(TEAM_NUMBER);
                return (
                  <Link
                    key={m._id}
                    to={`/matches/${encodeURIComponent(m.matchKey)}`}
                    className="shrink-0"
                  >
                    <Badge
                      variant={
                        m.primarySubmittedCount >= 6 ? "default" : "outline"
                      }
                      className={cn(
                        "h-8 gap-1.5 px-2.5 text-xs tabular-nums",
                        m.primarySubmittedCount < 6 && "bg-background",
                        isRed
                          ? "border-red-500/40"
                          : "border-blue-500/40",
                      )}
                    >
                      <span className="font-bold">{label}</span>
                      {played ? (
                        <span>
                          {m.redScore}-{m.blueScore}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">
                          {m.primarySubmittedCount}/6
                        </span>
                      )}
                    </Badge>
                  </Link>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}

      <div className="flex flex-wrap gap-1.5">
        {tabs.map((tab) => (
          <Button
            key={tab.key}
            type="button"
            size="sm"
            variant={filter === tab.key ? "default" : "outline"}
            onClick={() => setFilter(tab.key)}
          >
            {tab.label}
          </Button>
        ))}
      </div>

      <div className="grid gap-2">
        {filtered.map((m) => {
          const label = formatMatchLabel(
            m.compLevel,
            m.setNumber,
            m.matchNumber,
          );
          const hasScore =
            m.redScore !== undefined && m.blueScore !== undefined;
          const winner =
            m.winningAlliance ??
            (hasScore
              ? m.redScore! > m.blueScore!
                ? "red"
                : m.blueScore! > m.redScore!
                  ? "blue"
                  : "tie"
              : undefined);
          return (
            <Card
              key={m._id}
              className={cn(
                "py-0 transition-colors hover:bg-muted/40",
                m.hasTeam5515 && "border-l-4 border-l-bp-gold",
              )}
            >
              <CardContent className="flex items-center gap-2 px-3 py-2.5">
                <Link
                  to={`/matches/${encodeURIComponent(m.matchKey)}`}
                  className="flex min-w-0 flex-1 items-center gap-3"
                >
                  <div className="w-14 shrink-0">
                    <span className="font-bold tabular-nums">{label}</span>
                    {hasScore && (
                      <div className="flex items-center gap-1 text-[11px] font-medium tabular-nums">
                        <span
                          className={cn(
                            "text-red-600 dark:text-red-400",
                            winner === "red" && "font-bold underline",
                          )}
                        >
                          {m.redScore}
                        </span>
                        <span className="text-muted-foreground">-</span>
                        <span
                          className={cn(
                            "text-blue-600 dark:text-blue-400",
                            winner === "blue" && "font-bold underline",
                          )}
                        >
                          {m.blueScore}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex min-w-0 flex-1 flex-col gap-0.5 text-sm">
                    {renderTeamList(m.redTeams, "red")}
                    {renderTeamList(m.blueTeams, "blue")}
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
                    {m.myClaims.map((claim) => (
                      <Badge key={claim.reportId} className="tabular-nums">
                        {claim.teamNumber}
                        {claim.claimRole === "secondary"
                          ? ` (${tr("2nd", "复核")})`
                          : ""}
                        {claim.status === "claimed" ? " *" : ""}
                      </Badge>
                    ))}
                    <Badge
                      variant={
                        m.primarySubmittedCount >= 6 ? "default" : "secondary"
                      }
                      className="tabular-nums"
                    >
                      {m.primarySubmittedCount}/6
                    </Badge>
                    {m.secondaryCount > 0 && (
                      <Badge variant="outline" className="tabular-nums">
                        +{m.secondaryCount} {tr("2nd", "复核")}
                      </Badge>
                    )}
                    {m.superNoteCount > 0 && (
                      <Badge
                        variant="outline"
                        className="gap-1 tabular-nums"
                        title={tr("Super notes", "观察笔记")}
                      >
                        <StickyNote className="size-3" />
                        {m.superNoteCount}
                      </Badge>
                    )}
                  </div>
                </Link>

                <Button
                  nativeButton={false}
                  variant="ghost"
                  size="icon-sm"
                  className="shrink-0"
                  aria-label={tr(`Predict ${label}`, `预测 ${label}`)}
                  title={tr("Open predictor", "打开比赛预测")}
                  render={
                    <Link
                      to={`/predictor?match=${encodeURIComponent(m.matchKey)}`}
                    />
                  }
                >
                  <TrendingUp className="size-4" />
                </Button>
              </CardContent>
            </Card>
          );
        })}

        {filtered.length === 0 && (
          <p className="text-sm text-muted-foreground">
            {matches.length === 0
              ? tr(
                  "No schedule yet — import the event or add practice matches in Event Setup.",
                  "暂无赛程 — 请在赛事设置中导入 TBA 赛程或添加练习赛。",
                )
              : tr("No matches match this filter.", "该筛选下暂无场次。")}
          </p>
        )}
      </div>
    </div>
  );
}
