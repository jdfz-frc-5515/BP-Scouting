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

  if (event === undefined) {
    return (
      <div className="space-y-8">
        <div className="space-y-2">
          <Skeleton className="h-9 w-72" />
          <Skeleton className="h-5 w-52" />
        </div>
        <Skeleton className="h-36 w-full rounded-xl" />
        <div className="grid gap-10 lg:grid-cols-12">
          <Skeleton className="h-52 lg:col-span-5" />
          <Skeleton className="h-64 lg:col-span-7" />
        </div>
      </div>
    );
  }

  if (event === null) {
    return (
      <section className="max-w-xl border-t border-b border-border py-10">
        <h1 className="font-display text-[clamp(1.75rem,3vw,2.35rem)] leading-[1.1] font-bold tracking-[-0.03em]">
          {tr("No event configured", "尚未配置赛事")}
        </h1>
        <p className="mt-3 text-[0.9375rem] text-muted-foreground">
          {me?.role === "admin" ? (
            <>
              {tr("Open ", "请前往 ")}
              <Link
                className="font-medium text-primary underline underline-offset-4 hover:text-bp-blue-hover"
                to="/setup"
              >
                {tr("Event setup", "赛事设置")}
              </Link>
              {tr(
                " and import a TBA event to start scouting.",
                " 导入 TBA 赛事即可开始使用。",
              )}
            </>
          ) : (
            tr(
              "Ask your admin to import an event in Event setup.",
              "请联系管理员在赛事设置中导入赛事。",
            )
          )}
        </p>
      </section>
    );
  }

  const totalTeams = teams?.length ?? 0;
  const totalMatches = matches?.length ?? 0;
  const pitScouted = teams?.filter((t) => t.pitScouted).length ?? 0;
  const reportTotal =
    teams?.reduce((s, t) => s + t.stats.rawReportCount, 0) ?? 0;
  const matchesDone =
    matches?.filter((m) => m.primarySubmittedCount >= 6).length ?? 0;

  const matchPct =
    totalMatches > 0 ? Math.round((matchesDone / totalMatches) * 100) : 0;
  const pitPct = totalTeams > 0 ? Math.round((pitScouted / totalTeams) * 100) : 0;

  const team5515 = teams?.find((t) => t.number === TEAM_NUMBER);
  const matches5515 = matches?.filter((m) => m.hasTeam5515) ?? [];
  const next5515Match =
    matches5515.find((m) => m.redScore == null && m.blueScore == null) ??
    matches5515[matches5515.length - 1];
  const isNext5515Upcoming =
    next5515Match != null &&
    next5515Match.redScore == null &&
    next5515Match.blueScore == null;

  const fieldOps = [
    {
      to: "/matches",
      icon: ClipboardList,
      title: tr("Match scouting", "比赛侦察"),
      desc: tr(
        `${reportTotal} reports, ${matchesDone}/${totalMatches} matches covered`,
        `${reportTotal} 份记录，${matchesDone}/${totalMatches} 场已满员`,
      ),
      pct: matchPct,
      pctLabel: `${matchPct}%`,
    },
    {
      to: "/pit",
      icon: Wrench,
      title: tr("Pit scouting", "维修区侦察"),
      desc: tr(
        `${pitScouted}/${totalTeams} teams documented`,
        `已调研 ${pitScouted}/${totalTeams} 支队伍`,
      ),
      pct: pitPct,
      pctLabel: `${pitPct}%`,
    },
  ];

  const strategyLinks = [
    {
      to: "/teams",
      icon: Users,
      title: tr("Teams and export", "队伍与导出"),
      desc: tr(
        `${totalTeams} teams at ${event.key}, rankings and CSV export`,
        `${event.key} 共 ${totalTeams} 支队伍，排名与 CSV 导出`,
      ),
    },
    {
      to: "/predictor",
      icon: Swords,
      title: tr("Match predictor", "比赛预测"),
      desc: tr(
        "Blended scout and EPA alliance win probability",
        "融合侦察数据与 EPA 的胜率预测",
      ),
    },
    {
      to: "/alliance",
      icon: Trophy,
      title: tr("Alliance captain board", "联盟选拔看板"),
      desc: tr(
        "Eight-alliance draft board and 5515 partner ranker",
        "实时八联盟选拔与 5515 搭档评分",
      ),
    },
    {
      to: "/picklists",
      icon: ListOrdered,
      title: tr("Pick lists", "选队清单"),
      desc: tr("Personal drafts and primary board", "个人草稿与主选队表"),
    },
  ];

  return (
    <div className="space-y-8">
      <header>
        <h1 className="font-display text-[clamp(1.75rem,3vw,2.35rem)] leading-[1.1] font-bold tracking-[-0.03em] text-foreground">
          {event.name}
        </h1>
        <p className="mt-1.5 text-[0.8125rem] text-muted-foreground">
          <span className="tabular-nums">{event.key}</span>
          {", "}
          {tr("signed in as", "当前登录：")} {me?.name ?? me?.email}
          {me?.role === "admin" ? ` (${tr("admin", "管理员")})` : ""}
        </p>
      </header>

      {team5515 && (
        <section
          aria-label={tr("Team 5515 status", "5515 本站状态")}
          className="overflow-hidden rounded-xl border border-white/10 bg-bp-navy text-white"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-3.5 sm:px-6">
            <div className="flex flex-wrap items-center gap-3">
              <img
                src="/logos/bp-pbluer.png"
                alt="PBlueR"
                className="h-9 w-auto shrink-0 object-contain sm:h-11"
              />
              <h2 className="font-display text-[1.125rem] leading-tight font-semibold tracking-[-0.02em] text-white">
                <span className="mr-2 font-bold text-bp-gold-on-dark tabular-nums">
                  5515
                </span>
                {team5515.nickname || "Blue Power Robotics"}
              </h2>
            </div>
            <span className="text-[0.8125rem] text-white/70">
              {tr("Event status", "本站状态")}
            </span>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4">
            <div className="border-r border-b border-white/10 px-5 py-4 sm:px-6 lg:border-b-0">
              <p className="text-[0.8125rem] text-white/70">
                {tr("Rank", "排名")}
              </p>
              <p className="font-display mt-1 text-[clamp(1.4rem,2.2vw,1.875rem)] leading-none font-bold text-white tabular-nums">
                {team5515.tbaRank != null ? `#${team5515.tbaRank}` : "-"}
              </p>
            </div>

            <div className="border-b border-white/10 px-5 py-4 sm:px-6 lg:border-r lg:border-b-0">
              <p className="text-[0.8125rem] text-white/70">
                {tr("Record", "战绩")}
              </p>
              <p className="font-display mt-1 text-[clamp(1.4rem,2.2vw,1.875rem)] leading-none font-bold text-white tabular-nums">
                {team5515.tbaWins != null
                  ? `${team5515.tbaWins}-${team5515.tbaLosses ?? 0}-${team5515.tbaTies ?? 0}`
                  : "-"}
              </p>
            </div>

            <div className="border-r border-white/10 px-5 py-4 sm:px-6">
              <p className="text-[0.8125rem] text-white/70">
                {tr("EPA / Scout avg", "EPA / 侦察均值")}
              </p>
              <p className="font-display mt-1 text-[clamp(1.4rem,2.2vw,1.875rem)] leading-none font-bold text-white tabular-nums">
                {team5515.epaTotal != null ? team5515.epaTotal.toFixed(1) : "-"}
                <span className="mx-1.5 font-sans text-[0.9375rem] font-normal text-white/45">
                  /
                </span>
                {team5515.stats.totalPts?.avg != null
                  ? team5515.stats.totalPts.avg.toFixed(1)
                  : "-"}
              </p>
            </div>

            <div className="flex flex-col justify-between px-5 py-4 sm:px-6">
              <p className="text-[0.8125rem] text-white/70">
                {isNext5515Upcoming
                  ? tr("Next match", "下一场比赛")
                  : tr("Latest match", "最近一场比赛")}
              </p>
              {next5515Match ? (
                <div className="mt-1 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                  <Link
                    to={`/matches/${next5515Match.matchKey}`}
                    className="group font-display inline-flex items-center gap-1.5 text-[clamp(1.25rem,2vw,1.5rem)] leading-none font-bold text-bp-gold-on-dark transition-[opacity] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:opacity-85"
                  >
                    {formatMatchLabel(
                      next5515Match.compLevel,
                      next5515Match.setNumber,
                      next5515Match.matchNumber,
                    )}
                    <ArrowRight className="size-4 transition-[transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5" />
                  </Link>
                  <Link
                    to={`/predictor?match=${next5515Match.matchKey}`}
                    className="text-[0.8125rem] text-white/80 underline-offset-4 transition-[color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:text-white hover:underline"
                  >
                    {tr("Predict", "预测")}
                  </Link>
                </div>
              ) : (
                <p className="font-display mt-1 text-[clamp(1.4rem,2.2vw,1.875rem)] leading-none font-bold text-white tabular-nums">
                  -
                </p>
              )}
            </div>
          </div>
        </section>
      )}

      <div className="grid gap-10 lg:grid-cols-12">
        <section className="lg:col-span-5">
          <h2 className="bp-section-title border-b border-border pb-3 text-foreground">
            {tr("Field operations", "赛场侦察")}
          </h2>
          <div className="divide-y divide-border border-b border-border">
            {fieldOps.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className="group block border-l-2 border-l-transparent py-5 pr-2 pl-0 transition-[background-color,border-color,padding] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-l-primary hover:bg-secondary/55 hover:pl-4"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <item.icon className="size-4.5 shrink-0 text-primary" />
                    <span className="text-[0.9375rem] font-semibold text-foreground">
                      {item.title}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[0.8125rem] font-medium text-muted-foreground tabular-nums">
                      {item.pctLabel}
                    </span>
                    <ArrowRight className="size-4 text-muted-foreground transition-[color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5 group-hover:text-primary" />
                  </div>
                </div>
                <p className="mt-1.5 text-[0.8125rem] text-muted-foreground tabular-nums">
                  {item.desc}
                </p>
                <div
                  role="progressbar"
                  aria-valuenow={item.pct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label={item.title}
                  className="mt-3.5 h-1.5 w-full overflow-hidden rounded-full bg-secondary"
                >
                  <div
                    className="h-full bg-primary transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                    style={{ width: `${item.pct}%` }}
                  />
                </div>
              </Link>
            ))}
          </div>
        </section>

        <section className="lg:col-span-7">
          <h2 className="bp-section-title border-b border-border pb-3 text-foreground">
            {tr("Strategy and selection", "策略与选拔")}
          </h2>
          <div className="divide-y divide-border border-b border-border">
            {strategyLinks.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className="group flex items-center justify-between gap-4 border-l-2 border-l-transparent py-4.5 pr-2 pl-0 transition-[background-color,border-color,padding] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-l-primary hover:bg-secondary/55 hover:pl-4"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <item.icon className="mt-0.5 size-4.5 shrink-0 text-muted-foreground transition-[color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:text-primary" />
                  <div className="min-w-0">
                    <p className="text-[0.9375rem] font-semibold text-foreground">
                      {item.title}
                    </p>
                    <p className="mt-0.5 text-[0.8125rem] text-muted-foreground">
                      {item.desc}
                    </p>
                  </div>
                </div>
                <ArrowRight className="size-4 shrink-0 text-muted-foreground transition-[color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5 group-hover:text-primary" />
              </Link>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
