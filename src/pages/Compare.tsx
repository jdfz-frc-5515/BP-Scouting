import { useQuery } from "convex/react";
import { Plus, X } from "lucide-react";
import { useMemo } from "react";
import { useSearchParams } from "react-router";
import { api } from "../../convex/_generated/api";
import { Sparkline } from "@/components/analytics/MatchTrendChart";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
} from "@/config/gameConfig";
import { useI18n } from "@/lib/i18n";
import { useActiveEvent } from "@/lib/useActiveEvent";
import { cn } from "@/lib/utils";

const TEAM_COLORS = [
  "#1D74F5",
  "#F5B700",
  "#17A398",
  "#D93025",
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
  if (value === undefined) return "—";
  if (field.type === "boolean") return value === true ? tr("Yes", "是") : tr("No", "否");
  if (field.type === "choice") {
    const opt = field.options?.find((o) => o.value === value);
    return opt ? localize(opt.label) : String(value);
  }
  return String(value);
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
      <p className="text-muted-foreground">
        {tr("No active event.", "当前无启用赛事。")}
      </p>
    );
  }
  if (!teams) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-12 w-full" />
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
    v === null ? "—" : `${Math.round(v * 100)}%`;
  const fmtNum = (v: number | null) => (v === null ? "—" : String(v));
  const fmt1 = (v: number | null) => (v === null ? "—" : v.toFixed(1));

  const kpiRows: MetricRow[] = [
    {
      label: tr("TBA Rank", "TBA 排名"),
      values: selectedTeams.map((t) => t.tbaRank ?? null),
      mode: "min",
      format: (v) => (v === null ? "—" : `#${v}`),
    },
    {
      label: "EPA",
      values: selectedTeams.map((t) => t.epaTotal ?? null),
      mode: "max",
      format: fmt1,
    },
    {
      label: tr("Total Avg", "总分均值"),
      values: selectedTeams.map((t) => t.stats.totalPts?.avg ?? null),
      mode: "max",
      format: fmtNum,
    },
    {
      label: tr("Total Median", "总分中位"),
      values: selectedTeams.map((t) => t.stats.totalPts?.median ?? null),
      mode: "max",
      format: fmtNum,
    },
    {
      label: tr("Total Max", "单场最高"),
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
      label: tr("Auto Avg", "自动均值"),
      values: selectedTeams.map((t) => t.stats.autoPts?.avg ?? null),
      mode: "max",
      format: fmtNum,
    },
    {
      label: tr("Teleop Avg", "手动均值"),
      values: selectedTeams.map((t) => t.stats.teleopPts?.avg ?? null),
      mode: "max",
      format: fmtNum,
    },
    {
      label: tr("Endgame Avg", "终局均值"),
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
      label: tr("Driver Avg", "操控均值"),
      values: selectedTeams.map((t) => t.stats.avgDriverRating),
      mode: "max",
      format: fmtNum,
    },
    {
      label: tr("Defense Avg", "防守均值"),
      values: selectedTeams.map((t) => t.stats.avgDefenseRating),
      mode: "max",
      format: fmtNum,
    },
    {
      label: tr("Breakdown Rate", "故障率"),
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
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight">
            {tr("Team Comparison", "队伍对比")}
          </h1>
          <p className="text-xs text-muted-foreground">
            {tr("Pick 2–4 teams for side-by-side KPIs, trends, and pit specs.", "选择 2–4 支队伍横向对比数据、趋势与硬件规格。")}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {has5515 && selectedNums.length < 4 && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => updateSelected([TEAM_NUMBER, ...selectedNums])}
            >
              <Plus data-icon="inline-start" />
              {TEAM_NUMBER}
            </Button>
          )}
          {selectedNums.length < 4 && availableTeams.length > 0 && (
            <Select value="" onValueChange={addTeam}>
              <SelectTrigger className="h-9 w-48">
                <SelectValue placeholder={tr("Add team…", "添加队伍…")} />
              </SelectTrigger>
              <SelectContent align="end">
                {availableTeams.map((t) => (
                  <SelectItem key={t._id} value={String(t.number)}>
                    {t.number} · {t.nickname}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>
      </div>

      {selectedTeams.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {selectedTeams.map((t, idx) => (
            <Badge
              key={t._id}
              variant="secondary"
              className="gap-1.5 py-1 pr-1.5 pl-2.5 text-sm"
            >
              <span
                className="inline-block size-2.5 rounded-full"
                style={{ backgroundColor: TEAM_COLORS[idx % TEAM_COLORS.length] }}
              />
              <span className="font-bold tabular-nums">{t.number}</span>
              <span className="max-w-28 truncate text-xs text-muted-foreground">
                {t.nickname}
              </span>
              <button
                type="button"
                onClick={() => removeTeam(t.number)}
                className="ml-0.5 rounded-full p-0.5 hover:bg-muted"
                aria-label={tr(`Remove team ${t.number}`, `移除 ${t.number}`)}
              >
                <X className="size-3.5" />
              </button>
            </Badge>
          ))}
        </div>
      )}

      {selectedTeams.length < 2 ? (
        <Card className="border-dashed py-10 text-center">
          <CardContent className="text-sm text-muted-foreground">
            {tr(
              "Select at least 2 teams (up to 4) using the dropdown above or from the Teams page.",
              "请从上方下拉菜单或队伍页选择 2–4 支队伍开始对比。",
            )}
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {selectedTeams.map((t, idx) => {
              const color = TEAM_COLORS[idx % TEAM_COLORS.length];
              return (
                <Card key={t._id} className="gap-2 py-3">
                  <CardHeader className="px-3 pb-0">
                    <CardTitle className="flex items-center justify-between gap-2 text-sm">
                      <span className="flex items-center gap-1.5 truncate">
                        <span
                          className="inline-block size-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: color }}
                        />
                        <span className="font-bold tabular-nums">{t.number}</span>
                        <span className="truncate font-normal text-muted-foreground">
                          {t.nickname}
                        </span>
                      </span>
                      <span className="shrink-0 text-xs font-normal tabular-nums text-muted-foreground">
                        {t.stats.scoutedMatchCount} {tr("m", "场")}
                      </span>
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-1 px-3">
                    <Sparkline
                      data={t.stats.matchHistory}
                      median={t.stats.totalPts?.median ?? null}
                      color={color}
                    />
                    <div className="flex items-center justify-between text-[11px] tabular-nums text-muted-foreground">
                      <span>
                        {tr("Avg", "均值")}{" "}
                        <strong className="text-foreground">
                          {t.stats.totalPts?.avg ?? "—"}
                        </strong>
                      </span>
                      <span>
                        {tr("Med", "中位")}{" "}
                        <strong className="text-foreground">
                          {t.stats.totalPts?.median ?? "—"}
                        </strong>
                      </span>
                      <span>
                        {t.stats.totalPts
                          ? `${t.stats.totalPts.min}–${t.stats.totalPts.max}`
                          : "—"}
                      </span>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>

          <Card className="gap-0 overflow-hidden py-0">
            <div className="border-b px-4 py-2.5">
              <h2 className="text-sm font-semibold">
                {tr("Performance KPIs", "核心数据对比")}
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b bg-muted/50 text-xs text-muted-foreground">
                  <tr>
                    <th className="sticky left-0 bg-muted/95 px-3 py-2 text-left font-medium">
                      {tr("Metric", "指标")}
                    </th>
                    {selectedTeams.map((t, idx) => (
                      <th
                        key={t._id}
                        className="min-w-24 px-3 py-2 text-right font-bold tabular-nums text-foreground"
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <span
                            className="inline-block size-2 rounded-full"
                            style={{
                              backgroundColor: TEAM_COLORS[idx % TEAM_COLORS.length],
                            }}
                          />
                          {t.number}
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {kpiRows.map((row) => {
                    const best = getBestIndexSet(row.values, row.mode);
                    return (
                      <tr key={row.label}>
                        <td className="sticky left-0 bg-card px-3 py-2 text-muted-foreground">
                          {row.label}
                        </td>
                        {row.values.map((val, idx) => (
                          <td
                            key={selectedTeams[idx]._id}
                            className={cn(
                              "px-3 py-2 text-right tabular-nums",
                              best.has(idx) &&
                                "bg-emerald-500/10 font-bold text-emerald-700 dark:text-emerald-300",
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
          </Card>

          <Card className="gap-0 overflow-hidden py-0">
            <div className="border-b px-4 py-2.5">
              <h2 className="text-sm font-semibold">
                {tr("Pit Capabilities & Top Tags", "硬件能力与高频标签")}
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b bg-muted/50 text-xs text-muted-foreground">
                  <tr>
                    <th className="sticky left-0 bg-muted/95 px-3 py-2 text-left font-medium">
                      {tr("Attribute", "属性")}
                    </th>
                    {selectedTeams.map((t) => (
                      <th
                        key={t._id}
                        className="min-w-28 px-3 py-2 text-left font-bold tabular-nums text-foreground"
                      >
                        {t.number}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {pitFields.map((field) => (
                    <tr key={field.key}>
                      <td className="sticky left-0 bg-card px-3 py-2 text-muted-foreground">
                        {localize(field.label)}
                      </td>
                      {selectedTeams.map((t) => (
                        <td key={t._id} className="px-3 py-2">
                          {t.pitAnswers
                            ? formatPitVal(
                                field,
                                t.pitAnswers[field.key],
                                tr,
                                localize,
                              )
                            : "—"}
                        </td>
                      ))}
                    </tr>
                  ))}
                  <tr>
                    <td className="sticky left-0 bg-card px-3 py-2 text-muted-foreground">
                      {tr("Top Tags", "高频标签")}
                    </td>
                    {selectedTeams.map((t) => {
                      const top = Object.entries(t.stats.tagCounts)
                        .sort((a, b) => b[1] - a[1])
                        .slice(0, 4);
                      return (
                        <td key={t._id} className="px-3 py-2">
                          {top.length === 0 ? (
                            <span className="text-muted-foreground">—</span>
                          ) : (
                            <div className="flex flex-wrap gap-1">
                              {top.map(([key, count]) => {
                                const desc = tagByKey.get(key);
                                return (
                                  <Badge
                                    key={key}
                                    variant="outline"
                                    className="text-[11px] tabular-nums"
                                  >
                                    {desc ? localize(desc.label) : key} ×{count}
                                  </Badge>
                                );
                              })}
                            </div>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
