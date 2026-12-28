import { useQuery } from "convex/react";
import {
  ArrowRight,
  ClipboardList,
  ListOrdered,
  Swords,
  Trophy,
  Users,
  Wrench,
} from "lucide-react";
import { Link } from "react-router";
import { api } from "../../convex/_generated/api";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useI18n } from "@/lib/i18n";
import { useActiveEvent } from "@/lib/useActiveEvent";
import { formatMatchLabel, TEAM_NUMBER } from "@/config/gameConfig";

export function Home() {
  const { tr } = useI18n();
  const me = useQuery(api.users.currentUser);
  const event = useActiveEvent();
  const teams = useQuery(
    api.teams.listWithStats,
    event ? { eventId: event._id } : "skip",
  );
  const matches = useQuery(
    api.matches.listMatches,
    event ? { eventId: event._id } : "skip",
  );

  if (event === undefined) return <Skeleton className="h-40 w-full" />;

  if (event === null) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>{tr("No event configured", "尚未配置赛事")}</CardTitle>
          <CardDescription>
            {me?.role === "admin" ? (
              <>
                {tr("Head to ", "请前往 ")}
                <Link className="underline" to="/setup">
                  {tr("Event setup", "赛事设置")}
                </Link>
                {tr(
                  " and import a TBA event to get started.",
                  " 导入 TBA 赛事即可开始使用。",
                )}
              </>
            ) : (
              tr(
                "Ask your admin to import an event in Event setup.",
                "请联系管理员在赛事设置中导入赛事。",
              )
            )}
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const pitScouted = teams?.filter((t) => t.pitScouted).length ?? 0;
  const reportTotal =
    teams?.reduce((s, t) => s + t.stats.rawReportCount, 0) ?? 0;
  const matchesDone =
    matches?.filter((m) => m.primarySubmittedCount >= 6).length ?? 0;

  const team5515 = teams?.find((t) => t.number === TEAM_NUMBER);
  const matches5515 = matches?.filter((m) => m.hasTeam5515) ?? [];
  const next5515Match =
    matches5515.find((m) => m.redScore == null && m.blueScore == null) ??
    matches5515[matches5515.length - 1];
  const isNext5515Upcoming =
    next5515Match != null &&
    next5515Match.redScore == null &&
    next5515Match.blueScore == null;

  const tiles = [
    {
      to: "/matches",
      icon: ClipboardList,
      title: tr("Match Scouting", "比赛侦察"),
      desc: tr(
        `${reportTotal} reports · ${matchesDone}/${matches?.length ?? 0} matches fully covered`,
        `${reportTotal} 份记录 · ${matchesDone}/${matches?.length ?? 0} 场已满员`,
      ),
    },
    {
      to: "/pit",
      icon: Wrench,
      title: tr("Pit Scouting", "维修区侦察"),
      desc: tr(
        `${pitScouted}/${teams?.length ?? 0} teams scouted`,
        `已调研 ${pitScouted}/${teams?.length ?? 0} 支队伍`,
      ),
    },
    {
      to: "/teams",
      icon: Users,
      title: tr("Teams & Export", "队伍与导出"),
      desc: tr(
        `${teams?.length ?? 0} teams at ${event.key} · CSV export`,
        `${event.key} 共 ${teams?.length ?? 0} 支队伍 · 支持导出 CSV`,
      ),
    },
    {
      to: "/predictor",
      icon: Swords,
      title: tr("Match Predictor", "比赛预测"),
      desc: tr(
        "Blended scout + EPA alliance win probability",
        "融合侦察数据与 EPA 的胜率预测",
      ),
    },
    {
      to: "/alliance",
      icon: Trophy,
      title: tr("Alliance Captain Board", "联盟选拔看板"),
      desc: tr(
        "Live 8-alliance selection & 5515 partner ranker",
        "实时八联盟选拔与 5515 搭档评分",
      ),
    },
    {
      to: "/picklists",
      icon: ListOrdered,
      title: tr("Pick Lists", "选队清单"),
      desc: tr("Personal drafts + primary board", "个人草稿与主选队表"),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold tracking-tight">{event.name}</h1>
            <Badge variant="outline">{event.key}</Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            {tr("Signed in as", "当前登录：")} {me?.name ?? me?.email}
            {me?.role === "admin" && ` (${tr("admin", "管理员")})`}
          </p>
        </div>
      </div>

      {team5515 && (
        <Card className="border-bp-gold/40 bg-bp-navy text-white">
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <Badge className="bg-bp-gold font-bold text-bp-navy hover:bg-bp-gold">
                  5515
                </Badge>
                <span>{team5515.nickname || "Blue Power Robotics"}</span>
              </CardTitle>
              <span className="text-xs text-white/70">
                {tr("Team 5515 Snapshot", "5515 本站状态")}
              </span>
            </div>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-4">
            <div className="rounded-lg bg-white/10 p-3">
              <p className="text-xs text-white/70">{tr("TBA Rank", "TBA 排名")}</p>
              <p className="mt-0.5 text-lg font-bold tabular-nums">
                {team5515.tbaRank != null ? `#${team5515.tbaRank}` : "—"}
              </p>
            </div>
            <div className="rounded-lg bg-white/10 p-3">
              <p className="text-xs text-white/70">{tr("Record (W-L-T)", "战绩")}</p>
              <p className="mt-0.5 text-lg font-bold tabular-nums">
                {team5515.tbaWins != null
                  ? `${team5515.tbaWins}-${team5515.tbaLosses ?? 0}-${team5515.tbaTies ?? 0}`
                  : "—"}
              </p>
            </div>
            <div className="rounded-lg bg-white/10 p-3">
              <p className="text-xs text-white/70">EPA / {tr("Scout Avg", "侦察均值")}</p>
              <p className="mt-0.5 text-lg font-bold tabular-nums">
                {team5515.epaTotal != null ? team5515.epaTotal.toFixed(1) : "—"}
                <span className="mx-1.5 text-sm font-normal text-white/50">/</span>
                {team5515.stats.totalPts?.avg != null
                  ? team5515.stats.totalPts.avg.toFixed(1)
                  : "—"}
              </p>
            </div>
            <div className="flex flex-col justify-between rounded-lg bg-white/10 p-3">
              <p className="text-xs text-white/70">
                {isNext5515Upcoming
                  ? tr("Next 5515 Match", "下一场 5515 比赛")
                  : tr("Latest 5515 Match", "最近一场 5515 比赛")}
              </p>
              {next5515Match ? (
                <div className="mt-1 flex items-center justify-between gap-2">
                  <Link
                    to={`/matches/${next5515Match.matchKey}`}
                    className="inline-flex items-center gap-1 text-base font-bold text-bp-gold hover:underline"
                  >
                    {formatMatchLabel(
                      next5515Match.compLevel,
                      next5515Match.setNumber,
                      next5515Match.matchNumber,
                    )}
                    <ArrowRight className="size-4" />
                  </Link>
                  <Link
                    to={`/predictor?match=${next5515Match.matchKey}`}
                    className="text-xs text-white/80 underline-offset-2 hover:underline"
                  >
                    {tr("Predict", "预测")}
                  </Link>
                </div>
              ) : (
                <p className="mt-0.5 text-lg font-bold">—</p>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {tiles.map((t) => (
          <Link key={t.to} to={t.to} className="group">
            <Card className="h-full transition-colors hover:border-bp-blue/50 hover:bg-muted/40">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <t.icon className="size-5 text-bp-blue" />
                  <span>{t.title}</span>
                </CardTitle>
                <CardDescription>{t.desc}</CardDescription>
              </CardHeader>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
