import { useQuery } from "convex/react";
import { Plus, X } from "lucide-react";
import { useMemo } from "react";
import { useSearchParams } from "react-router";
import { api } from "../../convex/_generated/api";
import { Sparkline } from "@/components/analytics/MatchTrendChart";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  TEAM_NUMBER,
  pitFields,
  tags as gameTags,
  type MetricValue,
  type PitFieldDescriptor,
  type TagSentiment,
} from "@/config/gameConfig";
import { useI18n } from "@/lib/i18n";
import { useActiveEvent } from "@/lib/useActiveEvent";
import { cn } from "@/lib/utils";

const TEAM_COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--alliance-red)",
] as const;

const tagByKey = new Map(gameTags.map((t) => [t.key, t]));

function parseTeamsParam(raw: string | null): number[] {
  if (!raw) return [];
  const seen = new Set<number>();
  const out: number[] = [];
  for (const part of raw.split(",")) {
    const n = Number(part.trim());
    if (Number.isInteger(n) && n > 0 && !seen.has(n)) {
      seen.add(n);
      out.push(n);
      if (out.length === 4) break;
    }
  }
  return out;
}

function formatPitVal(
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

function sentimentDotClass(sentiment: TagSentiment): string {
  if (sentiment === "pos") return "bg-emerald-600 dark:bg-emerald-400";
  if (sentiment === "neg") return "bg-destructive";
  return "bg-muted-foreground/60";
}

export function Compare() {
  const { tr, localize } = useI18n();
  const [searchParams, setSearchParams] = useSearchParams();
  const event = useActiveEvent();
  const teams = useQuery(
    api.teams.listWithStats,
    event ? { eventId: event._id } : "skip",
  );

  const selectedNums = useMemo(
    () => parseTeamsParam(searchParams.get("teams")),
    [searchParams],
  );

  const updateSelected = (next: number[]) => {
    const params = new URLSearchParams(searchParams);
    if (next.length > 0) params.set("teams", next.join(","));
    else params.delete("teams");
    setSearchParams(params, { replace: true });
  };

  if (event === null) {
    return (
      <p className="text-[15px] text-muted-foreground">
        {tr("No active event.", "当前无启用赛事。")}
      </p>
    );
  }
  if (!teams) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-9 w-48" />
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const teamByNumber = new Map(teams.map((t) => [t.number, t]));
  const selectedTeams = selectedNums
    .map((n) => teamByNumber.get(n))
    .filter((t): t is (typeof teams)[number] => t !== undefined);
  const availableTeams = teams.filter((t) => !selectedNums.includes(t.number));
  const has5515 =
    teamByNumber.has(TEAM_NUMBER) && !selectedNums.includes(TEAM_NUMBER);

  const addTeam = (raw: string | null) => {
    if (!raw || selectedNums.length >= 4) return;
    const n = Number(raw);
    if (Number.isInteger(n) && !selectedNums.includes(n)) {
      updateSelected([...selectedNums, n]);
    }
  };

  const removeTeam = (num: number) => {
    updateSelected(selectedNums.filter((n) => n !== num));
  };

  type MetricRow = {
    label: string;
    values: (number | null)[];
    mode: "max" | "min";
    format: (v: number | null) => string;
  };

  const fmtPct = (v: number | null) =>
    v === null ? "-" : `${Math.round(v * 100)}%`;
  const fmtNum = (v: number | null) => (v === null ? "-" : String(v));
  const fmt1 = (v: number | null) => (v === null ? "-" : v.toFixed(1));

  const kpiRows: MetricRow[] = [
    {
      label: tr("TBA rank", "TBA 排名"),
      values: selectedTeams.map((t) => t.tbaRank ?? null),
      mode: "min",
      format: (v) => (v === null ? "-" : `#${v}`),
    },
    {
      label: "EPA",
      values: selectedTeams.map((t) => t.epaTotal ?? null),
      mode: "max",
      format: fmt1,
    },
    {
      label: tr("Total avg", "总分均值"),
      values: selectedTeams.map((t) => t.stats.totalPts?.avg ?? null),
      mode: "max",
      format: fmtNum,
    },
    {
      label: tr("Total median", "总分中位"),
      values: selectedTeams.map((t) => t.stats.totalPts?.median ?? null),
      mode: "max",
      format: fmtNum,
    },
    {
      label: tr("Total max", "单场最高"),
      values: selectedTeams.map((t) => t.stats.totalPts?.max ?? null),
      mode: "max",
      format: fmtNum,
    },
    {
      label: tr("Total SD", "标准差 SD"),
      values: selectedTeams.map((t) => t.stats.totalPts?.sd ?? null),
      mode: "min",
      format: fmtNum,
    },
    {
      label: tr("Auto avg", "自动均值"),
      values: selectedTeams.map((t) => t.stats.autoPts?.avg ?? null),
      mode: "max",
      format: fmtNum,
    },
    {
      label: tr("Teleop avg", "手动均值"),
      values: selectedTeams.map((t) => t.stats.teleopPts?.avg ?? null),
      mode: "max",
      format: fmtNum,
    },
    {
      label: tr("Endgame avg", "终局均值"),
      values: selectedTeams.map((t) => t.stats.endgamePts?.avg ?? null),
      mode: "max",
      format: fmtNum,
    },
    {
      label: tr("Climb %", "爬升率"),
      values: selectedTeams.map((t) => t.stats.climbSuccessRate),
      mode: "max",
      format: fmtPct,
    },
    {
      label: tr("Driver avg", "操控均值"),
      values: selectedTeams.map((t) => t.stats.avgDriverRating),
      mode: "max",
      format: fmtNum,
    },
    {
      label: tr("Defense avg", "防守均值"),
      values: selectedTeams.map((t) => t.stats.avgDefenseRating),
      mode: "max",
      format: fmtNum,
    },
    {
      label: tr("Breakdown rate", "故障率"),
      values: selectedTeams.map((t) =>
        t.stats.scoutedMatchCount > 0
          ? (t.stats.tagCounts.broke_down ?? 0) / t.stats.scoutedMatchCount
          : null,
      ),
      mode: "min",
      format: fmtPct,
    },
  ];

  const getBestIndexSet = (values: (number | null)[], mode: "max" | "min") => {
    const valid = values.filter((v): v is number => v !== null);
    if (valid.length < 2) return new Set<number>();
    const target = mode === "max" ? Math.max(...valid) : Math.min(...valid);
    if (valid.every((v) => v === target)) return new Set<number>();
    const best = new Set<number>();
    values.forEach((v, i) => {
      if (v === target) best.add(i);
    });
    return best;
  };

  return (
    <div className="space-y-8">
      <header className="space-y-1.5">
        <h1 className="font-display text-[clamp(1.75rem,3vw,2.25rem)] leading-[1.1] font-bold tracking-[-0.03em] text-foreground">
          {tr("Team comparison", "队伍对比")}
        </h1>
        <p className="text-[13px] text-muted-foreground">
          {tr(
            "Pick 2-4 teams for side-by-side KPIs, trends, and pit specs.",
            "选择 2-4 支队伍横向对比数据、趋势与硬件规格。",
          )}
        </p>
      </header>

      <div className="flex flex-col gap-3 border-y border-border py-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {selectedTeams.length === 0 ? (
            <span className="text-[13px] text-muted-foreground">
              {tr("No teams selected yet.", "尚未选择对比队伍。")}
            </span>
          ) : (
            selectedTeams.map((t, idx) => (
              <button
                key={t._id}
                type="button"
                onClick={() => removeTeam(t.number)}
                className="inline-flex items-center gap-2 rounded-md border border-border bg-card px-2.5 py-1.5 text-[13px] transition-[color,border-color,background-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-primary/50"
                aria-label={tr(`Remove team ${t.number}`, `移除 ${t.number}`)}
              >
                <span
                  className="inline-block size-2 shrink-0 rounded-full"
                  style={{
                    backgroundColor: TEAM_COLORS[idx % TEAM_COLORS.length],
                  }}
                />
                <span className="font-display font-bold text-foreground tabular-nums">
                  {t.number}
                </span>
                <span className="max-w-28 truncate text-muted-foreground">
                  {t.nickname}
                </span>
                <X className="size-3.5 text-muted-foreground" />
              </button>
            ))
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {has5515 && selectedNums.length < 4 && (
            <Button
              variant="outline"
              className="h-9 text-[13px]"
              onClick={() => updateSelected([TEAM_NUMBER, ...selectedNums])}
            >
              <Plus data-icon="inline-start" />
              {TEAM_NUMBER}
            </Button>
          )}
          {selectedNums.length < 4 && availableTeams.length > 0 && (
            <Select value="" onValueChange={addTeam}>
              <SelectTrigger className="h-9 w-52 text-[13px]">
                <SelectValue placeholder={tr("Add team...", "添加队伍...")} />
              </SelectTrigger>
              <SelectContent align="end">
                {availableTeams.map((t) => (
                  <SelectItem
                    key={t._id}
                    value={String(t.number)}
                    className="text-[13px]"
                  >
                    {t.number} {t.nickname}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>
      </div>

      {selectedTeams.length < 2 ? (
        <div className="border-b border-dashed border-border py-14 text-center text-[15px] text-muted-foreground">
          {tr(
            "Select at least 2 teams (up to 4) using the selector above or from the Teams table.",
            "请从上方选择器或队伍列表中选择 2-4 支队伍开始对比。",
          )}
        </div>
      ) : (
        <>
          <section className="space-y-3">
            <h2 className="bp-section-title text-foreground">
              {tr("Score trends", "得分趋势")}
            </h2>
            <div className="grid grid-cols-1 border-y border-border sm:grid-cols-2 lg:grid-cols-4">
              {selectedTeams.map((t, idx) => {
                const color = TEAM_COLORS[idx % TEAM_COLORS.length];
                const isLast = idx === selectedTeams.length - 1;
                const isRightEdgeSm = idx % 2 === 1;
                const isBottomRowSm =
                  idx >= Math.floor((selectedTeams.length - 1) / 2) * 2;
                return (
                  <div
                    key={t._id}
                    className={cn(
                      "flex flex-col gap-3 py-4 sm:px-4",
                      !isLast && "border-b border-border lg:border-b-0",
                      isBottomRowSm && "sm:border-b-0",
                      !isRightEdgeSm &&
                        !isLast &&
                        "sm:border-r sm:border-border",
                      !isLast && "lg:border-r lg:border-border",
                    )}
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="flex min-w-0 items-baseline gap-2">
                        <span
                          className="inline-block size-2 shrink-0 translate-y-[-1px] rounded-full"
                          style={{ backgroundColor: color }}
                        />
                        <span className="font-display shrink-0 text-[15px] font-bold text-foreground tabular-nums">
                          {t.number}
                        </span>
                        <span className="truncate text-[13px] text-muted-foreground">
                          {t.nickname}
                        </span>
                      </span>
                      <span className="shrink-0 text-[13px] text-muted-foreground tabular-nums">
                        {t.stats.scoutedMatchCount} {tr("m", "场")}
                      </span>
                    </div>

                    <Sparkline
                      data={t.stats.matchHistory}
                      median={t.stats.totalPts?.median ?? null}
                      color={color}
                    />

                    <div className="flex items-center justify-between text-[13px] text-muted-foreground tabular-nums">
                      <span>
                        {tr("Avg", "均值")}{" "}
                        <strong className="font-semibold text-foreground">
                          {t.stats.totalPts?.avg ?? "-"}
                        </strong>
                      </span>
                      <span>
                        {tr("Med", "中位")}{" "}
                        <strong className="font-semibold text-foreground">
                          {t.stats.totalPts?.median ?? "-"}
                        </strong>
                      </span>
                      <span>
                        {t.stats.totalPts
                          ? `${t.stats.totalPts.min}-${t.stats.totalPts.max}`
                          : "-"}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="space-y-3">
            <h2 className="bp-section-title text-foreground">
              {tr("Performance KPIs", "核心数据对比")}
            </h2>
            <div className="overflow-x-auto border-y border-border">
              <table className="w-full text-[13px]">
                <thead className="border-b border-border text-muted-foreground">
                  <tr>
                    <th className="sticky left-0 bg-background py-3 pr-4 text-left font-medium">
                      {tr("Metric", "指标")}
                    </th>
                    {selectedTeams.map((t, idx) => (
                      <th
                        key={t._id}
                        className="font-display min-w-24 px-3 py-3 text-right font-bold text-foreground tabular-nums"
                      >
                        <span className="inline-flex items-center justify-end gap-1.5">
                          <span
                            className="inline-block size-2 rounded-full"
                            style={{
                              backgroundColor:
                                TEAM_COLORS[idx % TEAM_COLORS.length],
                            }}
                          />
                          {t.number}
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {kpiRows.map((row) => {
                    const best = getBestIndexSet(row.values, row.mode);
                    return (
                      <tr key={row.label}>
                        <td className="sticky left-0 bg-background py-2.5 pr-4 whitespace-nowrap text-muted-foreground">
                          {row.label}
                        </td>
                        {row.values.map((val, idx) => (
                          <td
                            key={selectedTeams[idx]._id}
                            className={cn(
                              "px-3 py-2.5 text-right text-foreground tabular-nums",
                              best.has(idx) &&
                                "bg-primary/[0.08] font-semibold text-primary shadow-[inset_0_-2px_0_var(--primary)] dark:bg-primary/[0.15] dark:text-[#7eadff]",
                            )}
                          >
                            {row.format(val)}
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <section className="space-y-3">
            <h2 className="bp-section-title text-foreground">
              {tr("Pit capabilities and top tags", "硬件能力与高频标签")}
            </h2>
            <div className="overflow-x-auto border-y border-border">
              <table className="w-full text-[13px]">
                <thead className="border-b border-border text-muted-foreground">
                  <tr>
                    <th className="sticky left-0 bg-background py-3 pr-4 text-left font-medium">
                      {tr("Attribute", "属性")}
                    </th>
                    {selectedTeams.map((t, idx) => (
                      <th
                        key={t._id}
                        className="font-display min-w-32 px-3 py-3 text-left font-bold text-foreground tabular-nums"
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <span
                            className="inline-block size-2 rounded-full"
                            style={{
                              backgroundColor:
                                TEAM_COLORS[idx % TEAM_COLORS.length],
                            }}
                          />
                          {t.number}
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {pitFields.map((field) => (
                    <tr key={field.key}>
                      <td className="sticky left-0 bg-background py-2.5 pr-4 whitespace-nowrap text-muted-foreground">
                        {localize(field.label)}
                      </td>
                      {selectedTeams.map((t) => (
                        <td key={t._id} className="px-3 py-2.5 text-foreground">
                          {t.pitAnswers
                            ? formatPitVal(
                                field,
                                t.pitAnswers[field.key],
                                tr,
                                localize,
                              )
                            : "-"}
                        </td>
                      ))}
                    </tr>
                  ))}
                  <tr>
                    <td className="sticky left-0 bg-background py-3 pr-4 align-top whitespace-nowrap text-muted-foreground">
                      {tr("Top tags", "高频标签")}
                    </td>
                    {selectedTeams.map((t) => {
                      const top = Object.entries(t.stats.tagCounts)
                        .sort((a, b) => b[1] - a[1])
                        .slice(0, 4);
                      return (
                        <td key={t._id} className="px-3 py-3 align-top">
                          {top.length === 0 ? (
                            <span className="text-muted-foreground">-</span>
                          ) : (
                            <ul className="space-y-1.5">
                              {top.map(([key, count]) => {
                                const desc = tagByKey.get(key);
                                const sentiment = desc?.sentiment ?? "neutral";
                                return (
                                  <li
                                    key={key}
                                    className="flex items-center gap-1.5 whitespace-nowrap tabular-nums"
                                  >
                                    <span
                                      className={cn(
                                        "inline-block size-1.5 shrink-0 rounded-full",
                                        sentimentDotClass(sentiment),
                                      )}
                                    />
                                    <span className="text-foreground">
                                      {desc ? localize(desc.label) : key}
                                    </span>
                                    <span className="text-muted-foreground">
                                      ×{count}
                                    </span>
                                  </li>
                                );
                              })}
                            </ul>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
