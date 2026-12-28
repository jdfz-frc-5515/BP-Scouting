import { useQuery } from "convex/react";
import { Check, Star } from "lucide-react";
import { Link } from "react-router";
import { api } from "../../convex/_generated/api";
import { Badge } from "@/components/ui/badge";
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
      <p className="text-muted-foreground">
        {tr("No active event.", "当前无激活赛事。")}
      </p>
    );
  }
  if (!teams) return <Skeleton className="h-60 w-full" />;

  const done = teams.filter((t) => t.pitScouted).length;
  const pct = teams.length > 0 ? Math.round((done / teams.length) * 100) : 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-lg font-bold">{tr("Pit scouting", "维修区采集")}</h1>
          <p className="text-sm text-muted-foreground">
            {tr(
              `${done}/${teams.length} teams scouted — tap a team to scout it`,
              `已完成 ${done}/${teams.length} 支队伍 — 点击队伍开始记录`,
            )}
          </p>
        </div>
        <Badge variant="secondary" className="tabular-nums">
          {pct}%
        </Badge>
      </div>

      <div className="h-2 overflow-hidden rounded-full bg-muted">
        <div
          className="h-full bg-emerald-600 transition-all"
          style={{ width: `${pct}%` }}
        />
      </div>

      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6">
        {teams.map((t) => {
          const is5515 = t.number === TEAM_NUMBER;
          return (
            <Link
              key={t._id}
              to={`/pit/${t.number}`}
              className={cn(
                "relative flex h-20 flex-col items-center justify-center rounded-lg border p-1 transition-colors",
                t.pitScouted
                  ? "border-emerald-600/40 bg-emerald-500/10 hover:bg-emerald-500/20"
                  : "hover:bg-muted",
                is5515 && "border-bp-gold ring-2 ring-bp-gold/60",
              )}
            >
              {is5515 && (
                <Star className="absolute top-1 left-1 size-3.5 fill-bp-gold text-amber-600 dark:text-bp-gold" />
              )}
              {t.pitScouted && (
                <Check className="absolute top-1 right-1 size-4 text-emerald-600" />
              )}
              <span className="text-lg font-bold tabular-nums">{t.number}</span>
              <span className="w-full truncate text-center text-xs text-muted-foreground">
                {t.nickname}
              </span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
