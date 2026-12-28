import { useConvex, useQuery } from "convex/react";
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  Download,
  Loader2,
  Search,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import { api } from "../../convex/_generated/api";
import { TeamDetailDialog } from "@/components/teams/TeamDetailDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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

export function Teams() {
  const { tr } = useI18n();
  const navigate = useNavigate();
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
  const [openTeam, setOpenTeam] = useState<number | null>(null);
  const [exporting, setExporting] = useState<ExportKind | null>(null);

  const sortOptions: { key: SortKey; label: string }[] = [
    { key: "number", label: tr("Team #", "队号") },
    { key: "tbaRank", label: tr("TBA Rank", "TBA 排名") },
    { key: "epaTotal", label: "EPA" },
    { key: "avgTotal", label: tr("Avg Pts", "场均总分") },
    { key: "medianTotal", label: tr("Median Pts", "中位总分") },
    { key: "avgAuto", label: tr("Auto Avg", "自动均值") },
    { key: "avgTeleop", label: tr("Teleop Avg", "手动均值") },
    { key: "avgEndgame", label: tr("Endgame Avg", "终局均值") },
    { key: "climbRate", label: tr("Climb %", "爬升率") },
    { key: "driverAvg", label: tr("Driver Avg", "操控均值") },
    { key: "tier", label: tr("Pick Tier", "选队梯队") },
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
        toast.warning(tr("Select up to 4 teams to compare", "最多选择 4 支队伍对比"));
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
        downloadCsv(`${prefix}_teams_summary.csv`, buildTeamsSummaryCsv(data.teams));
      } else if (kind === "matches") {
        downloadCsv(
          `${prefix}_match_reports.csv`,
          buildMatchReportsCsv(data.matchReports),
        );
      } else {
        downloadCsv(`${prefix}_pit_reports.csv`, buildPitReportsCsv(data.pitReports));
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
      <p className="text-muted-foreground">
        {tr("No active event.", "当前无启用赛事。")}
      </p>
    );
  }
  if (!teams) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  const currentSortLabel =
    sortOptions.find((o) => o.key === sortKey)?.label ?? "";

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder={tr(
              "Search team number or name…",
              "搜索队号或队名…",
            )}
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="h-10 pl-9"
          />
        </div>

        <div className="flex items-center gap-2">
          <Select
            value={sortKey}
            onValueChange={(value) => {
              if (value) handleSortChange(value as SortKey);
            }}
          >
            <SelectTrigger className="h-10 w-36 sm:w-40" aria-label={tr("Sort by", "排序")}>
              <SelectValue>{currentSortLabel}</SelectValue>
            </SelectTrigger>
            <SelectContent align="end">
              {sortOptions.map((opt) => (
                <SelectItem key={opt.key} value={opt.key}>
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
                  className="h-10 shrink-0"
                  disabled={exporting !== null}
                />
              }
            >
              {exporting !== null ? (
                <Loader2 className="animate-spin" data-icon="inline-start" />
              ) : (
                <Download data-icon="inline-start" />
              )}
              <span className="hidden sm:inline">{tr("Export", "导出")}</span>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuLabel>
                {tr("Export CSV (UTF-8)", "导出 CSV (UTF-8)")}
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => void handleExport("summary")}>
                {tr("Teams Summary CSV", "队伍汇总 CSV")}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => void handleExport("matches")}>
                {tr("Raw Match Reports CSV", "原始比赛记录 CSV")}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => void handleExport("pit")}>
                {tr("Pit Reports CSV", "维修区访谈 CSV")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {selected.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-bp-blue/40 bg-bp-blue/10 px-3 py-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {selected.map((num) => (
              <Badge key={num} variant="secondary" className="gap-1 tabular-nums">
                {num}
                <button
                  type="button"
                  onClick={() => toggleSelect(num)}
                  className="rounded-full hover:text-foreground"
                  aria-label={tr(`Remove team ${num}`, `移除 ${num}`)}
                >
                  <X className="size-3" />
                </button>
              </Badge>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={() => setSelected([])}>
              {tr("Clear", "清空")}
            </Button>
            <Button
              size="sm"
              onClick={() =>
                navigate(`/compare?teams=${encodeURIComponent(selected.join(","))}`)
              }
            >
              <ArrowLeftRight data-icon="inline-start" />
              {tr(`Compare (${selected.length})`, `对比 (${selected.length})`)}
            </Button>
          </div>
        </div>
      )}

      {sortedTeams.length === 0 ? (
        <p className="rounded-lg border border-dashed py-10 text-center text-sm text-muted-foreground">
          {tr("No teams match your search.", "没有匹配的队伍。")}
        </p>
      ) : (
        <>
          <div className="hidden overflow-x-auto rounded-lg border bg-card md:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b bg-muted/50 text-xs text-muted-foreground">
                <tr>
                  <th className="w-10 px-3 py-2.5" />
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
                    label={tr("Med", "中位")}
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
                    label={tr("End", "终局")}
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
                    label={tr("Drv", "操控")}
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
                  <th className="px-3 py-2.5 text-right">{tr("Pit", "访谈")}</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {sortedTeams.map((t) => {
                  const is5515 = t.number === TEAM_NUMBER;
                  const isChecked = selected.includes(t.number);
                  return (
                    <tr
                      key={t._id}
                      onClick={() => setOpenTeam(t.number)}
                      className={cn(
                        "cursor-pointer transition-colors hover:bg-muted/50",
                        is5515 && "bg-bp-gold/10 hover:bg-bp-gold/15",
                        isChecked && !is5515 && "bg-bp-blue/5",
                      )}
                    >
                      <td
                        className="px-3 py-2.5"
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
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-2">
                          <span
                            className={cn(
                              "font-bold tabular-nums",
                              is5515 && "text-bp-blue",
                            )}
                          >
                            {t.number}
                          </span>
                          <span className="max-w-44 truncate font-medium">
                            {t.nickname}
                          </span>
                          <span className="text-xs tabular-nums text-muted-foreground">
                            ({t.stats.scoutedMatchCount})
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums">
                        {t.tbaRank !== undefined ? `#${t.tbaRank}` : "—"}
                      </td>
                      <td className="px-3 py-2.5 text-right font-medium tabular-nums">
                        {t.epaTotal !== undefined ? t.epaTotal.toFixed(1) : "—"}
                      </td>
                      <td className="px-3 py-2.5 text-right font-semibold tabular-nums">
                        {t.stats.totalPts?.avg ?? "—"}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-muted-foreground">
                        {t.stats.totalPts?.median ?? "—"}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums">
                        {t.stats.autoPts?.avg ?? "—"}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums">
                        {t.stats.teleopPts?.avg ?? "—"}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums">
                        {t.stats.endgamePts?.avg ?? "—"}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums">
                        {t.stats.climbSuccessRate !== null
                          ? `${Math.round(t.stats.climbSuccessRate * 100)}%`
                          : "—"}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums">
                        {t.stats.avgDriverRating ?? "—"}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {t.tier ? (
                          <Badge
                            variant="outline"
                            className="border-bp-gold/60 bg-bp-gold/15 text-xs"
                          >
                            {t.tier}
                          </Badge>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <Badge variant={t.pitScouted ? "default" : "outline"}>
                          {t.pitScouted ? "✓" : "—"}
                        </Badge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="grid gap-2 md:hidden">
            {sortedTeams.map((t) => {
              const is5515 = t.number === TEAM_NUMBER;
              const isChecked = selected.includes(t.number);
              return (
                <Card
                  key={t._id}
                  className={cn(
                    "cursor-pointer py-3 transition-colors hover:bg-muted/50",
                    is5515 && "border-bp-gold/70 bg-bp-gold/10",
                    isChecked && !is5515 && "border-bp-blue/50 bg-bp-blue/5",
                  )}
                  onClick={() => setOpenTeam(t.number)}
                >
                  <CardContent className="space-y-2 px-3.5">
                    <div className="flex items-center gap-2.5">
                      <div onClick={(e) => e.stopPropagation()}>
                        <Checkbox
                          checked={isChecked}
                          onCheckedChange={() => toggleSelect(t.number)}
                          aria-label={tr(
                            `Select team ${t.number}`,
                            `选择队伍 ${t.number}`,
                          )}
                        />
                      </div>
                      <span
                        className={cn(
                          "w-12 shrink-0 text-lg font-bold tabular-nums",
                          is5515 && "text-bp-blue",
                        )}
                      >
                        {t.number}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">{t.nickname}</p>
                        <p className="text-xs tabular-nums text-muted-foreground">
                          {t.stats.scoutedMatchCount}{" "}
                          {tr("matches", "场")}
                          {t.tbaRank !== undefined && ` · #${t.tbaRank}`}
                          {t.epaTotal !== undefined &&
                            ` · EPA ${t.epaTotal.toFixed(1)}`}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <Badge variant={t.pitScouted ? "default" : "outline"}>
                          {t.pitScouted
                            ? tr("Pit ✓", "访谈 ✓")
                            : tr("No pit", "未访谈")}
                        </Badge>
                        {t.tier && (
                          <Badge
                            variant="secondary"
                            className="border-bp-gold/50 bg-bp-gold/15"
                          >
                            {t.tier}
                          </Badge>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-4 gap-1.5 rounded-md bg-muted/50 px-2 py-1.5 text-center text-[11px] tabular-nums">
                      <div>
                        <p className="text-muted-foreground">{tr("Avg", "均值")}</p>
                        <p className="font-semibold">
                          {t.stats.totalPts?.avg ?? "—"}
                        </p>
                      </div>
                      <div>
                        <p className="text-muted-foreground">{tr("Med", "中位")}</p>
                        <p className="font-semibold">
                          {t.stats.totalPts?.median ?? "—"}
                        </p>
                      </div>
                      <div>
                        <p className="text-muted-foreground">{tr("Climb", "爬升")}</p>
                        <p className="font-semibold">
                          {t.stats.climbSuccessRate !== null
                            ? `${Math.round(t.stats.climbSuccessRate * 100)}%`
                            : "—"}
                        </p>
                      </div>
                      <div>
                        <p className="text-muted-foreground">{tr("Drv", "操控")}</p>
                        <p className="font-semibold">
                          {t.stats.avgDriverRating ?? "—"}
                        </p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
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
        "cursor-pointer px-3 py-2.5 select-none whitespace-nowrap hover:text-foreground",
        align === "right" && "text-right",
        active && "text-foreground",
      )}
      onClick={onClick}
    >
      <span
        className={cn(
          "inline-flex items-center gap-0.5",
          align === "right" && "justify-end",
        )}
      >
        {label}
        {active &&
          (dir === "asc" ? (
            <ArrowUp className="size-3" />
          ) : (
            <ArrowDown className="size-3" />
          ))}
      </span>
    </th>
  );
}
