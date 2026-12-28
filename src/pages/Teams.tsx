import { useConvex, useQuery } from "convex/react";
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  Check,
  Download,
  Loader2,
  Search,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { toast } from "sonner";
import { api } from "../../convex/_generated/api";
import { TeamDetailDialog } from "@/components/teams/TeamDetailDialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { TEAM_NUMBER } from "@/config/gameConfig";
import {
  buildMatchReportsCsv,
  buildPitReportsCsv,
  buildTeamsSummaryCsv,
  downloadCsv,
} from "@/lib/csvExport";
import { useI18n } from "@/lib/i18n";
import { useActiveEvent } from "@/lib/useActiveEvent";
import { cn } from "@/lib/utils";

type SortKey =
  | "number"
  | "tbaRank"
  | "epaTotal"
  | "avgTotal"
  | "medianTotal"
  | "avgAuto"
  | "avgTeleop"
  | "avgEndgame"
  | "climbRate"
  | "driverAvg"
  | "tier";

type ExportKind = "summary" | "matches" | "pit";

const TIER_ORDER: Record<string, number> = {
  "Tier 1": 1,
  "Tier 2": 2,
  "Tier 3": 3,
  DNP: 4,
};

const ASC_DEFAULT_KEYS = new Set<SortKey>(["number", "tbaRank", "tier"]);

function TierCell({ tier }: { tier: string }) {
  const dotClass =
    tier === "Tier 1"
      ? "bg-bp-gold"
      : tier === "Tier 2"
        ? "bg-primary"
        : tier === "DNP"
          ? "bg-destructive"
          : "bg-muted-foreground/60";
  const textClass =
    tier === "Tier 1" || tier === "Tier 2"
      ? "font-semibold text-foreground"
      : tier === "DNP"
        ? "font-medium text-destructive"
        : "text-muted-foreground";

  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap text-[13px]", textClass)}>
      <span className={cn("inline-block size-1.5 shrink-0 rounded-full", dotClass)} />
      {tier}
    </span>
  );
}

export function Teams() {
  const { tr } = useI18n();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const convex = useConvex();
  const event = useActiveEvent();
  const teams = useQuery(
    api.teams.listWithStats,
    event ? { eventId: event._id } : "skip",
  );

  const [filter, setFilter] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("number");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [selected, setSelected] = useState<number[]>([]);
  const [exporting, setExporting] = useState<ExportKind | null>(null);

  const teamParam = searchParams.get("team");
  const openTeam =
    teamParam && /^\d+$/.test(teamParam) ? Number(teamParam) : null;
  const setOpenTeam = (teamNumber: number | null) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (teamNumber === null) next.delete("team");
        else next.set("team", String(teamNumber));
        return next;
      },
      { replace: true },
    );
  };

  const sortOptions: { key: SortKey; label: string }[] = [
    { key: "number", label: tr("Team #", "队号") },
    { key: "tbaRank", label: tr("TBA rank", "TBA 排名") },
    { key: "epaTotal", label: "EPA" },
    { key: "avgTotal", label: tr("Avg pts", "场均总分") },
    { key: "medianTotal", label: tr("Median pts", "中位总分") },
    { key: "avgAuto", label: tr("Auto avg", "自动均值") },
    { key: "avgTeleop", label: tr("Teleop avg", "手动均值") },
    { key: "avgEndgame", label: tr("Endgame avg", "终局均值") },
    { key: "climbRate", label: tr("Climb %", "爬升率") },
    { key: "driverAvg", label: tr("Driver avg", "操控均值") },
    { key: "tier", label: tr("Pick tier", "选队梯队") },
  ];

  const handleSortChange = (next: SortKey) => {
    if (next === sortKey) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(next);
      setSortDir(ASC_DEFAULT_KEYS.has(next) ? "asc" : "desc");
    }
  };

  const toggleSelect = (teamNumber: number) => {
    setSelected((prev) => {
      if (prev.includes(teamNumber)) {
        return prev.filter((n) => n !== teamNumber);
      }
      if (prev.length >= 4) {
        toast.warning(
          tr("Select up to 4 teams to compare", "最多选择 4 支队伍对比"),
        );
        return prev;
      }
      return [...prev, teamNumber];
    });
  };

  const handleExport = async (kind: ExportKind) => {
    if (!event) return;
    setExporting(kind);
    try {
      const data = await convex.query(api.teams.exportEventData, {
        eventId: event._id,
      });
      if (!data) {
        toast.error(tr("Event data unavailable", "无法获取赛事数据"));
        return;
      }
      const prefix = data.event.key;
      if (kind === "summary") {
        downloadCsv(
          `${prefix}_teams_summary.csv`,
          buildTeamsSummaryCsv(data.teams),
        );
      } else if (kind === "matches") {
        downloadCsv(
          `${prefix}_match_reports.csv`,
          buildMatchReportsCsv(data.matchReports),
        );
      } else {
        downloadCsv(
          `${prefix}_pit_reports.csv`,
          buildPitReportsCsv(data.pitReports),
        );
      }
      toast.success(tr("CSV exported", "CSV 已导出"));
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : tr("Export failed", "导出失败"),
      );
    } finally {
      setExporting(null);
    }
  };

  const sortedTeams = useMemo(() => {
    if (!teams) return [];
    const q = filter.trim().toLowerCase();
    const filtered = q
      ? teams.filter(
          (t) =>
            String(t.number).includes(q) ||
            t.nickname.toLowerCase().includes(q) ||
            (t.city?.toLowerCase().includes(q) ?? false),
        )
      : teams;

    const getVal = (t: (typeof filtered)[number]): number | null => {
      switch (sortKey) {
        case "number":
          return t.number;
        case "tbaRank":
          return t.tbaRank ?? null;
        case "epaTotal":
          return t.epaTotal ?? null;
        case "avgTotal":
          return t.stats.totalPts?.avg ?? null;
        case "medianTotal":
          return t.stats.totalPts?.median ?? null;
        case "avgAuto":
          return t.stats.autoPts?.avg ?? null;
        case "avgTeleop":
          return t.stats.teleopPts?.avg ?? null;
        case "avgEndgame":
          return t.stats.endgamePts?.avg ?? null;
        case "climbRate":
          return t.stats.climbSuccessRate;
        case "driverAvg":
          return t.stats.avgDriverRating;
        case "tier":
          return t.tier ? (TIER_ORDER[t.tier] ?? 99) : null;
      }
    };

    const dir = sortDir === "asc" ? 1 : -1;
    return [...filtered].sort((a, b) => {
      const av = getVal(a);
      const bv = getVal(b);
      if (av === null && bv === null) return a.number - b.number;
      if (av === null) return 1;
      if (bv === null) return -1;
      if (av !== bv) return (av - bv) * dir;
      return a.number - b.number;
    });
  }, [teams, filter, sortKey, sortDir]);

  if (event === null) {
    return (
      <p className="text-[15px] text-muted-foreground">
        {tr("No active event.", "当前无启用赛事。")}
      </p>
    );
  }
  if (!event || !teams) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-9 w-40" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-80 w-full" />
      </div>
    );
  }

  const currentSortLabel =
    sortOptions.find((o) => o.key === sortKey)?.label ?? "";

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="font-display text-[clamp(1.75rem,3vw,2.25rem)] leading-[1.1] font-bold tracking-[-0.03em] text-foreground">
          {tr("Teams", "队伍")}
        </h1>
        <p className="text-[13px] text-muted-foreground tabular-nums">
          {tr(
            `${sortedTeams.length} of ${teams.length} teams, ${event.key}`,
            `${sortedTeams.length}/${teams.length} 支队伍，${event.key}`,
          )}
        </p>
      </header>

      <div className="flex flex-col gap-2.5 border-y border-border py-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder={tr("Search team number, name, or city", "搜索队号、队名或城市")}
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="h-10 pl-9 text-[15px]"
          />
        </div>

        <div className="flex items-center gap-2">
          <Select
            value={sortKey}
            onValueChange={(value) => {
              if (value) handleSortChange(value as SortKey);
            }}
          >
            <SelectTrigger
              className="h-10 w-38 text-[13px] sm:w-42"
              aria-label={tr("Sort by", "排序")}
            >
              <SelectValue>{currentSortLabel}</SelectValue>
            </SelectTrigger>
            <SelectContent align="end">
              {sortOptions.map((opt) => (
                <SelectItem key={opt.key} value={opt.key} className="text-[13px]">
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Button
            variant="outline"
            size="icon"
            className="size-10 shrink-0"
            onClick={() => setSortDir((d) => (d === "asc" ? "desc" : "asc"))}
            aria-label={
              sortDir === "asc"
                ? tr("Sort ascending", "升序")
                : tr("Sort descending", "降序")
            }
            title={
              sortDir === "asc"
                ? tr("Ascending", "升序")
                : tr("Descending", "降序")
            }
          >
            {sortDir === "asc" ? <ArrowUp /> : <ArrowDown />}
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant="outline"
                  className="h-10 shrink-0 text-[13px]"
                  disabled={exporting !== null}
                />
              }
            >
              {exporting !== null ? (
                <Loader2 className="animate-spin" data-icon="inline-start" />
              ) : (
                <Download data-icon="inline-start" />
              )}
              <span>{tr("Export", "导出")}</span>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel className="text-[13px] font-medium text-muted-foreground">
                {tr("Export CSV (UTF-8)", "导出 CSV (UTF-8)")}
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="text-[13px]"
                onClick={() => void handleExport("summary")}
              >
                {tr("Teams summary CSV", "队伍汇总 CSV")}
              </DropdownMenuItem>
              <DropdownMenuItem
                className="text-[13px]"
                onClick={() => void handleExport("matches")}
              >
                {tr("Raw match reports CSV", "原始比赛记录 CSV")}
              </DropdownMenuItem>
              <DropdownMenuItem
                className="text-[13px]"
                onClick={() => void handleExport("pit")}
              >
                {tr("Pit reports CSV", "维修区访谈 CSV")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {selected.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-y border-l-[3px] border-border border-l-primary bg-primary/[0.06] px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[13px] text-muted-foreground">
              {tr("Compare selection:", "已选对比：")}
            </span>
            {selected.map((num) => (
              <button
                key={num}
                type="button"
                onClick={() => toggleSelect(num)}
                className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-2 py-0.5 text-[13px] font-semibold text-foreground tabular-nums transition-[color,border-color,background-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-primary/50 hover:text-primary"
                aria-label={tr(`Remove team ${num}`, `移除 ${num}`)}
              >
                {num}
                <X className="size-3.5 text-muted-foreground" />
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              className="h-9 text-[13px]"
              onClick={() => setSelected([])}
            >
              {tr("Clear", "清空")}
            </Button>
            <Button
              className="h-9 text-[13px]"
              onClick={() =>
                navigate(
                  `/compare?teams=${encodeURIComponent(selected.join(","))}`,
                )
              }
            >
              <ArrowLeftRight data-icon="inline-start" />
              {tr(`Compare (${selected.length})`, `对比 (${selected.length})`)}
            </Button>
          </div>
        </div>
      )}

      {sortedTeams.length === 0 ? (
        <p className="border-y border-dashed border-border py-12 text-center text-[15px] text-muted-foreground">
          {tr("No teams match your search.", "没有匹配的队伍。")}
        </p>
      ) : (
        <>
          <div className="hidden overflow-x-auto border-y border-border md:block">
            <table className="w-full text-left text-[13px]">
              <thead className="sticky top-0 z-10 border-b border-border bg-background/95 text-[13px] text-muted-foreground backdrop-blur-xs">
                <tr>
                  <th className="w-10 py-3 pr-2 pl-3" />
                  <SortHeader
                    label={tr("Team", "队伍")}
                    active={sortKey === "number"}
                    dir={sortDir}
                    onClick={() => handleSortChange("number")}
                  />
                  <SortHeader
                    label={tr("Rank", "排名")}
                    active={sortKey === "tbaRank"}
                    dir={sortDir}
                    align="right"
                    onClick={() => handleSortChange("tbaRank")}
                  />
                  <SortHeader
                    label="EPA"
                    active={sortKey === "epaTotal"}
                    dir={sortDir}
                    align="right"
                    onClick={() => handleSortChange("epaTotal")}
                  />
                  <SortHeader
                    label={tr("Avg", "均值")}
                    active={sortKey === "avgTotal"}
                    dir={sortDir}
                    align="right"
                    onClick={() => handleSortChange("avgTotal")}
                  />
                  <SortHeader
                    label={tr("Median", "中位")}
                    active={sortKey === "medianTotal"}
                    dir={sortDir}
                    align="right"
                    onClick={() => handleSortChange("medianTotal")}
                  />
                  <SortHeader
                    label={tr("Auto", "自动")}
                    active={sortKey === "avgAuto"}
                    dir={sortDir}
                    align="right"
                    onClick={() => handleSortChange("avgAuto")}
                  />
                  <SortHeader
                    label={tr("Teleop", "手动")}
                    active={sortKey === "avgTeleop"}
                    dir={sortDir}
                    align="right"
                    onClick={() => handleSortChange("avgTeleop")}
                  />
                  <SortHeader
                    label={tr("Endgame", "终局")}
                    active={sortKey === "avgEndgame"}
                    dir={sortDir}
                    align="right"
                    onClick={() => handleSortChange("avgEndgame")}
                  />
                  <SortHeader
                    label={tr("Climb", "爬升")}
                    active={sortKey === "climbRate"}
                    dir={sortDir}
                    align="right"
                    onClick={() => handleSortChange("climbRate")}
                  />
                  <SortHeader
                    label={tr("Driver", "操控")}
                    active={sortKey === "driverAvg"}
                    dir={sortDir}
                    align="right"
                    onClick={() => handleSortChange("driverAvg")}
                  />
                  <SortHeader
                    label={tr("Tier", "梯队")}
                    active={sortKey === "tier"}
                    dir={sortDir}
                    align="right"
                    onClick={() => handleSortChange("tier")}
                  />
                  <th className="py-3 pr-3 pl-3 text-right font-medium whitespace-nowrap">
                    {tr("Pit", "访谈")}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {sortedTeams.map((t) => {
                  const is5515 = t.number === TEAM_NUMBER;
                  const isChecked = selected.includes(t.number);
                  return (
                    <tr
                      key={t._id}
                      onClick={() => setOpenTeam(t.number)}
                      className={cn(
                        "cursor-pointer transition-[background-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-secondary/65",
                        is5515 && "bg-bp-gold/[0.08] hover:bg-bp-gold/[0.14]",
                        isChecked && !is5515 && "bg-primary/[0.05]",
                      )}
                    >
                      <td
                        className={cn(
                          "py-3 pr-2 pl-3",
                          is5515 && "shadow-[inset_3px_0_0_var(--bp-gold)]",
                          isChecked &&
                            !is5515 &&
                            "shadow-[inset_3px_0_0_var(--primary)]",
                        )}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Checkbox
                          checked={isChecked}
                          onCheckedChange={() => toggleSelect(t.number)}
                          aria-label={tr(
                            `Select team ${t.number}`,
                            `选择队伍 ${t.number}`,
                          )}
                        />
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex items-baseline gap-2">
                          <span
                            className={cn(
                              "font-display font-bold tabular-nums",
                              is5515 ? "text-primary" : "text-foreground",
                            )}
                          >
                            {t.number}
                          </span>
                          <span className="max-w-44 truncate font-medium text-foreground">
                            {t.nickname}
                          </span>
                          <span className="text-[13px] text-muted-foreground tabular-nums">
                            ({t.stats.scoutedMatchCount})
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right text-muted-foreground tabular-nums">
                        {t.tbaRank !== undefined ? `#${t.tbaRank}` : "-"}
                      </td>
                      <td className="px-3 py-3 text-right font-medium text-foreground tabular-nums">
                        {t.epaTotal !== undefined ? t.epaTotal.toFixed(1) : "-"}
                      </td>
                      <td className="px-3 py-3 text-right font-semibold text-foreground tabular-nums">
                        {t.stats.totalPts?.avg ?? "-"}
                      </td>
                      <td className="px-3 py-3 text-right text-muted-foreground tabular-nums">
                        {t.stats.totalPts?.median ?? "-"}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums">
                        {t.stats.autoPts?.avg ?? "-"}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums">
                        {t.stats.teleopPts?.avg ?? "-"}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums">
                        {t.stats.endgamePts?.avg ?? "-"}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums">
                        {t.stats.climbSuccessRate !== null
                          ? `${Math.round(t.stats.climbSuccessRate * 100)}%`
                          : "-"}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums">
                        {t.stats.avgDriverRating ?? "-"}
                      </td>
                      <td className="px-3 py-3 text-right">
                        {t.tier ? (
                          <TierCell tier={t.tier} />
                        ) : (
                          <span className="text-muted-foreground">-</span>
                        )}
                      </td>
                      <td className="py-3 pr-3 pl-3 text-right">
                        {t.pitScouted ? (
                          <Check
                            className="ml-auto size-4 text-primary"
                            aria-label={tr("Pit scouted", "已访谈")}
                          />
                        ) : (
                          <span
                            className="text-muted-foreground"
                            aria-label={tr("Not pit scouted", "未访谈")}
                          >
                            -
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="divide-y divide-border border-y border-border md:hidden">
            {sortedTeams.map((t) => {
              const is5515 = t.number === TEAM_NUMBER;
              const isChecked = selected.includes(t.number);
              return (
                <div
                  key={t._id}
                  onClick={() => setOpenTeam(t.number)}
                  className={cn(
                    "cursor-pointer space-y-2.5 border-l-[3px] border-l-transparent py-3.5 pr-2 pl-3 transition-[background-color,border-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-secondary/60",
                    is5515 && "border-l-bp-gold bg-bp-gold/[0.08]",
                    isChecked && !is5515 && "border-l-primary bg-primary/[0.05]",
                  )}
                >
                  <div className="flex items-start gap-2.5">
                    <div
                      className="pt-0.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Checkbox
                        checked={isChecked}
                        onCheckedChange={() => toggleSelect(t.number)}
                        aria-label={tr(
                          `Select team ${t.number}`,
                          `选择队伍 ${t.number}`,
                        )}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <div className="flex min-w-0 items-baseline gap-2">
                          <span
                            className={cn(
                              "font-display shrink-0 text-[15px] font-bold tabular-nums",
                              is5515 ? "text-primary" : "text-foreground",
                            )}
                          >
                            {t.number}
                          </span>
                          <span className="truncate text-[15px] font-medium text-foreground">
                            {t.nickname}
                          </span>
                        </div>
                        <div className="flex shrink-0 items-center gap-2 text-[13px]">
                          {t.tier && <TierCell tier={t.tier} />}
                          {t.pitScouted && (
                            <span
                              className="inline-flex items-center gap-1 text-primary"
                              aria-label={tr("Pit scouted", "已访谈")}
                            >
                              <Check className="size-3.5" />
                              {tr("Pit", "访谈")}
                            </span>
                          )}
                        </div>
                      </div>
                      <p className="mt-0.5 text-[13px] text-muted-foreground tabular-nums">
                        {t.stats.scoutedMatchCount} {tr("matches", "场")}
                        {t.tbaRank !== undefined && `, #${t.tbaRank}`}
                        {t.epaTotal !== undefined &&
                          `, EPA ${t.epaTotal.toFixed(1)}`}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-4 gap-2 pl-7 text-[13px] tabular-nums">
                    <div>
                      <p className="text-muted-foreground">{tr("Avg", "均值")}</p>
                      <p className="font-semibold text-foreground">
                        {t.stats.totalPts?.avg ?? "-"}
                      </p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">
                        {tr("Median", "中位")}
                      </p>
                      <p className="font-semibold text-foreground">
                        {t.stats.totalPts?.median ?? "-"}
                      </p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">
                        {tr("Climb", "爬升")}
                      </p>
                      <p className="font-semibold text-foreground">
                        {t.stats.climbSuccessRate !== null
                          ? `${Math.round(t.stats.climbSuccessRate * 100)}%`
                          : "-"}
                      </p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">
                        {tr("Driver", "操控")}
                      </p>
                      <p className="font-semibold text-foreground">
                        {t.stats.avgDriverRating ?? "-"}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {event && openTeam !== null && (
        <TeamDetailDialog
          eventId={event._id}
          teamNumber={openTeam}
          onClose={() => setOpenTeam(null)}
        />
      )}
    </div>
  );
}

function SortHeader({
  label,
  active,
  dir,
  align = "left",
  onClick,
}: {
  label: string;
  active: boolean;
  dir: "asc" | "desc";
  align?: "left" | "right";
  onClick: () => void;
}) {
  return (
    <th
      className={cn(
        "px-3 py-3 font-medium whitespace-nowrap",
        align === "right" && "text-right",
      )}
    >
      <button
        type="button"
        onClick={onClick}
        className={cn(
          "inline-flex cursor-pointer items-center gap-1 select-none transition-[color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:text-foreground",
          align === "right" && "justify-end",
          active ? "font-semibold text-foreground" : "text-muted-foreground",
        )}
      >
        {label}
        {active &&
          (dir === "asc" ? (
            <ArrowUp className="size-3.5 text-primary" />
          ) : (
            <ArrowDown className="size-3.5 text-primary" />
          ))}
      </button>
    </th>
  );
}
