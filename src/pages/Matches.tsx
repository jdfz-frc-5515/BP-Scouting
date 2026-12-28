import { useQuery } from "convex/react";
import { ArrowRight, StickyNote } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { api } from "../../convex/_generated/api";
import { Button } from "@/components/ui/button";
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
      <p className="text-[15px] text-muted-foreground">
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
        "flex flex-wrap items-center gap-x-2.5 gap-y-0.5 tabular-nums",
        alliance === "red" ? "text-alliance-red" : "text-alliance-blue",
      )}
    >
      {teams.map((t) => (
        <span
          key={t}
          className={cn(
            t === TEAM_NUMBER &&
              "rounded-sm bg-bp-gold/20 px-1 font-bold text-foreground",
          )}
        >
          {t}
        </span>
      ))}
    </span>
  );

  return (
    <div className="space-y-7">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[clamp(1.75rem,3vw,2.25rem)] leading-[1.1] font-bold tracking-[-0.03em] text-foreground">
            {tr("Match scouting", "比赛侦察")}
          </h1>
          <p className="mt-1.5 text-[13px] text-muted-foreground">
            {tr(
              "Pick a match, claim a robot, and log the cycle counts.",
              "选择场次，认领队伍并开始记录。",
            )}
          </p>
        </div>
        {nextUnscouted && (
          <Button
            nativeButton={false}
            className="h-10 gap-1.5 px-4 text-[13px] font-semibold"
            render={
              <Link
                to={`/matches/${encodeURIComponent(nextUnscouted.matchKey)}`}
              />
            }
          >
            {tr("Next un-scouted match", "下一场待记")}:{" "}
            <span className="tabular-nums">
              {formatMatchLabel(
                nextUnscouted.compLevel,
                nextUnscouted.setNumber,
                nextUnscouted.matchNumber,
              )}
            </span>
            <ArrowRight className="size-4" />
          </Button>
        )}
      </header>

      {team5515Matches.length > 0 && (
        <section
          aria-label={tr(`Team ${TEAM_NUMBER} matches`, `Team ${TEAM_NUMBER} 场次`)}
          className="overflow-hidden rounded-xl border border-white/10 bg-bp-navy text-white"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-white/10 px-5 py-3">
            <h2 className="font-display text-[1.125rem] leading-tight font-semibold tracking-[-0.02em] text-white">
              <span className="mr-2 font-bold text-bp-gold-on-dark tabular-nums">
                {TEAM_NUMBER}
              </span>
              {tr("Matches", "场次")}
            </h2>
            <span className="text-[13px] text-white/70 tabular-nums">
              {team5515Matches.length} {tr("scheduled", "场")}
            </span>
          </div>
          <div className="flex divide-x divide-white/10 overflow-x-auto">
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
                  className={cn(
                    "flex min-w-[6.75rem] shrink-0 flex-col gap-1 border-t-2 px-4 py-3 transition-[background-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-bp-navy-soft",
                    isRed ? "border-t-alliance-red" : "border-t-alliance-blue",
                  )}
                >
                  <span className="font-display text-[15px] font-bold text-white tabular-nums">
                    {label}
                  </span>
                  {played ? (
                    <span className="text-[13px] font-medium text-white/85 tabular-nums">
                      {m.redScore}-{m.blueScore}
                    </span>
                  ) : (
                    <span
                      className={cn(
                        "text-[13px] font-medium tabular-nums",
                        m.primarySubmittedCount >= 6
                          ? "text-bp-gold-on-dark"
                          : "text-white/70",
                      )}
                    >
                      {m.primarySubmittedCount}/6
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
        </section>
      )}

      <div className="space-y-4">
        <div
          role="group"
          aria-label={tr("Filter matches", "筛选场次")}
          className="bp-segmented flex w-full overflow-x-auto sm:w-auto sm:inline-flex"
        >
          {tabs.map((tab) => {
            const active = filter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                data-active={active}
                aria-pressed={active}
                className="bp-segmented-item text-[13px] tabular-nums"
                onClick={() => setFilter(tab.key)}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="divide-y divide-border border-t border-b border-border">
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
              <div
                key={m._id}
                className={cn(
                  "flex items-center gap-3 border-l-2 py-3.5 pr-2 pl-3 transition-[background-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-secondary/50",
                  m.hasTeam5515 ? "border-l-bp-gold" : "border-l-transparent",
                )}
              >
                <Link
                  to={`/matches/${encodeURIComponent(m.matchKey)}`}
                  className="flex min-w-0 flex-1 items-center gap-4"
                >
                  <div className="w-18 shrink-0">
                    <span className="font-display block text-[15px] font-bold text-foreground tabular-nums">
                      {label}
                    </span>
                    {hasScore && (
                      <div className="flex items-center gap-1 text-[13px] tabular-nums">
                        <span
                          className={cn(
                            "text-alliance-red",
                            winner === "red" &&
                              "font-semibold underline underline-offset-2",
                          )}
                        >
                          {m.redScore}
                        </span>
                        <span className="text-muted-foreground">-</span>
                        <span
                          className={cn(
                            "text-alliance-blue",
                            winner === "blue" &&
                              "font-semibold underline underline-offset-2",
                          )}
                        >
                          {m.blueScore}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex min-w-0 flex-1 flex-col gap-0.5 text-[15px]">
                    {renderTeamList(m.redTeams, "red")}
                    {renderTeamList(m.blueTeams, "blue")}
                  </div>

                  <div className="flex shrink-0 flex-col items-end gap-0.5 text-right text-[13px] tabular-nums">
                    <span
                      className={cn(
                        "font-semibold",
                        m.primarySubmittedCount >= 6
                          ? "text-emerald-700 dark:text-emerald-400"
                          : "text-foreground",
                      )}
                    >
                      {m.primarySubmittedCount}/6
                    </span>
                    {(m.secondaryCount > 0 || m.superNoteCount > 0) && (
                      <span className="flex items-center gap-2 text-muted-foreground">
                        {m.secondaryCount > 0 && (
                          <span>
                            +{m.secondaryCount} {tr("2nd", "复核")}
                          </span>
                        )}
                        {m.superNoteCount > 0 && (
                          <span
                            className="inline-flex items-center gap-1"
                            title={tr("Super notes", "观察笔记")}
                          >
                            <StickyNote className="size-3.5" />
                            {m.superNoteCount}
                          </span>
                        )}
                      </span>
                    )}
                    {m.myClaims.length > 0 && (
                      <span className="font-medium text-primary">
                        {m.myClaims
                          .map(
                            (claim) =>
                              `${claim.teamNumber}${claim.claimRole === "secondary" ? ` (${tr("2nd", "复核")})` : ""}${claim.status === "claimed" ? "*" : ""}`,
                          )
                          .join(", ")}
                      </span>
                    )}
                  </div>
                </Link>

                <Link
                  to={`/predictor?match=${encodeURIComponent(m.matchKey)}`}
                  aria-label={tr(`Predict ${label}`, `预测 ${label}`)}
                  className="shrink-0 pl-2 text-[13px] font-medium text-primary underline-offset-4 transition-[color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:text-bp-blue-hover hover:underline"
                >
                  {tr("Predict", "预测")}
                </Link>
              </div>
            );
          })}

          {filtered.length === 0 && (
            <p className="py-6 text-[15px] text-muted-foreground">
              {matches.length === 0
                ? tr(
                    "No schedule yet: import the event or add practice matches in Event setup.",
                    "暂无赛程，请在赛事设置中导入 TBA 赛程或添加练习赛。",
                  )
                : tr("No matches match this filter.", "该筛选下暂无场次。")}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
