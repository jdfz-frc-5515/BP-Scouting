import { useQuery } from "convex/react";
import { Check } from "lucide-react";
import { Link } from "react-router";
import { api } from "../../convex/_generated/api";
import { Skeleton } from "@/components/ui/skeleton";
import { TEAM_NUMBER } from "@/config/gameConfig";
import { useI18n } from "@/lib/i18n";
import { useActiveEvent } from "@/lib/useActiveEvent";
import { cn } from "@/lib/utils";

export function Pit() {
  const { tr } = useI18n();
  const event = useActiveEvent();
  const teams = useQuery(
    api.teams.listWithStats,
    event ? { eventId: event._id } : "skip",
  );

  if (event === null) {
    return (
      <p className="text-[15px] text-muted-foreground">
        {tr("No active event.", "当前无激活赛事。")}
      </p>
    );
  }
  if (!teams) return <Skeleton className="h-60 w-full" />;

  const done = teams.filter((t) => t.pitScouted).length;
  const pct = teams.length > 0 ? Math.round((done / teams.length) * 100) : 0;

  return (
    <div className="space-y-6">
      <header className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h1 className="font-display text-[clamp(1.75rem,3vw,2.25rem)] leading-[1.1] font-bold tracking-[-0.03em] text-foreground">
              {tr("Pit scouting", "维修区采集")}
            </h1>
            <p className="mt-1.5 text-[13px] text-muted-foreground tabular-nums">
              {tr(
                `${done}/${teams.length} teams scouted, tap a team to open its form.`,
                `已完成 ${done}/${teams.length} 支队伍，点击队伍开始记录。`,
              )}
            </p>
          </div>
          <span className="font-display text-[1.25rem] font-semibold text-foreground tabular-nums">
            {pct}%
          </span>
        </div>

        <div
          role="progressbar"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={tr("Pit scouting completion", "维修区采集进度")}
          className="h-1.5 w-full overflow-hidden rounded-full bg-secondary"
        >
          <div
            className="h-full bg-emerald-600 transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{ width: `${pct}%` }}
          />
        </div>
      </header>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
        {teams.map((t) => {
          const is5515 = t.number === TEAM_NUMBER;
          return (
            <Link
              key={t._id}
              to={`/pit/${t.number}`}
              className={cn(
                "flex min-h-20 flex-col justify-between rounded-lg border px-3 py-2.5 transition-[background-color,border-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]",
                t.pitScouted
                  ? "border-emerald-600/35 bg-emerald-500/8 hover:bg-emerald-500/14"
                  : "border-border bg-card hover:bg-secondary/60",
                is5515 && "border-l-[3px] border-l-bp-gold",
              )}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="font-display text-[1.125rem] leading-tight font-bold text-foreground tabular-nums">
                  {t.number}
                </span>
                {t.pitScouted && (
                  <Check
                    className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                    aria-label={tr("Scouted", "已采集")}
                  />
                )}
              </div>
              <span className="truncate text-[13px] text-muted-foreground">
                {t.nickname || "-"}
              </span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
