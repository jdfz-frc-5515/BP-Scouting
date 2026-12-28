import { useQuery } from "convex/react";
import {
  ArrowLeftRight,
  CheckCircle2,
  Info,
  RotateCcw,
  XCircle,
} from "lucide-react";
import { useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { api } from "../../convex/_generated/api";
import {
  predictMatch,
  type TeamPredictionInput,
  type TeamStats,
} from "../../convex/lib/analytics";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { formatMatchLabel, TEAM_NUMBER } from "@/config/gameConfig";
import { useI18n } from "@/lib/i18n";
import { useActiveEvent } from "@/lib/useActiveEvent";
import { cn } from "@/lib/utils";

const EMPTY_STATS: TeamStats = {
  scoutedMatchCount: 0,
  rawReportCount: 0,
  totalPts: null,
  autoPts: null,
  teleopPts: null,
  endgamePts: null,
  fieldAvgs: {},
  climbSuccessRate: null,
  avgDriverRating: null,
  avgDefenseRating: null,
  defensePlayRate: null,
  tagCounts: {},
  matchHistory: [],
};

const SOURCE_TEXT_CLASS: Record<"hybrid" | "scout" | "epa" | "none", string> = {
  hybrid: "font-medium text-primary",
  scout: "font-medium text-emerald-700 dark:text-emerald-400",
  epa: "font-medium text-amber-800 dark:text-bp-gold",
  none: "text-muted-foreground",
};

type TeamWithStats = {
  number: number;
  nickname: string;
  stats: TeamStats;
  epaTotal?: number;
  epaAuto?: number;
  epaTeleop?: number;
  epaEndgame?: number;
};

function toPredictionInput(
  teamNumber: number,
  teamMap: Map<number, TeamWithStats>,
): TeamPredictionInput {
  const team = teamMap.get(teamNumber);
  if (!team) {
    return { teamNumber, stats: EMPTY_STATS };
  }
  return {
    teamNumber: team.number,
    nickname: team.nickname,
    stats: team.stats,
    epaTotal: team.epaTotal,
    epaAuto: team.epaAuto,
    epaTeleop: team.epaTeleop,
    epaEndgame: team.epaEndgame,
  };
}

function computeEventAvgRobot(teams: readonly TeamWithStats[]) {
  let auto = 0;
  let teleop = 0;
  let endgame = 0;
  let total = 0;
  let count = 0;
  for (const t of teams) {
    if (
      t.stats.scoutedMatchCount > 0 &&
      t.stats.autoPts &&
      t.stats.teleopPts &&
      t.stats.endgamePts &&
      t.stats.totalPts
    ) {
      auto += t.stats.autoPts.avg;
      teleop += t.stats.teleopPts.avg;
      endgame += t.stats.endgamePts.avg;
      total += t.stats.totalPts.avg;
      count += 1;
    } else if (t.epaTotal != null) {
      const a = t.epaAuto ?? t.epaTotal * 0.22;
      const te = t.epaTeleop ?? t.epaTotal * 0.63;
      const e = t.epaEndgame ?? t.epaTotal * 0.15;
      auto += a;
      teleop += te;
      endgame += e;
      total += a + te + e;
      count += 1;
    }
  }
  if (count === 0) return { auto: 0, teleop: 0, endgame: 0, total: 0 };
  return {
    auto: auto / count,
    teleop: teleop / count,
    endgame: endgame / count,
    total: total / count,
  };
}

export function Predictor() {
  const { tr } = useI18n();
  const [searchParams, setSearchParams] = useSearchParams();
  const event = useActiveEvent();
  const teams = useQuery(
    api.teams.listWithStats,
    event ? { eventId: event._id } : "skip",
  );
  const matches = useQuery(
    api.matches.listMatches,
    event ? { eventId: event._id } : "skip",
  );

  const [mode, setMode] = useState<"scheduled" | "sandbox">("scheduled");
  const [only5515, setOnly5515] = useState(false);
  const [priorK, setPriorK] = useState(3);
  const [manualMatchKey, setManualMatchKey] = useState<string | null>(null);
  const [sandboxRed, setSandboxRed] = useState<(number | null)[]>([
    null,
    null,
    null,
  ]);
  const [sandboxBlue, setSandboxBlue] = useState<(number | null)[]>([
    null,
    null,
    null,
  ]);

  const teamMap = useMemo(() => {
    const map = new Map<number, TeamWithStats>();
    for (const t of teams ?? []) map.set(t.number, t);
    return map;
  }, [teams]);

  const eventAvgRobot = useMemo(
    () => computeEventAvgRobot(teams ?? []),
    [teams],
  );

  const urlMatchKey = searchParams.get("match");
  const filteredMatches = useMemo(() => {
    const list = matches ?? [];
    return only5515 ? list.filter((m) => m.hasTeam5515) : list;
  }, [matches, only5515]);

  const selectedMatch = useMemo(() => {
    if (!matches || matches.length === 0) return null;
    const candidateKey = manualMatchKey ?? urlMatchKey;
    if (candidateKey) {
      const exact = matches.find((m) => m.matchKey === candidateKey);
      if (exact) return exact;
    }
    const pool = filteredMatches.length > 0 ? filteredMatches : matches;
    const upcoming5515 = pool.find(
      (m) => m.hasTeam5515 && m.redScore == null && m.blueScore == null,
    );
    return upcoming5515 ?? pool[0] ?? null;
  }, [matches, filteredMatches, manualMatchKey, urlMatchKey]);

  const matches5515 = useMemo(
    () => (matches ?? []).filter((m) => m.hasTeam5515),
    [matches],
  );

  // Fill empty sandbox slots with 5515 + first available teams without an effect.
  const effectiveSandbox = useMemo(() => {
    const sorted = [...(teams ?? [])]
      .sort(
        (a, b) =>
          (b.epaTotal ?? b.stats.totalPts?.avg ?? -1) -
          (a.epaTotal ?? a.stats.totalPts?.avg ?? -1),
      )
      .map((t) => t.number);
    const has5515 = teamMap.has(TEAM_NUMBER);
    const defaults = [
      ...(has5515 ? [TEAM_NUMBER] : []),
      ...sorted.filter((n) => n !== TEAM_NUMBER),
    ];
    const red = sandboxRed.map((val, i) => val ?? defaults[i] ?? null);
    const blue = sandboxBlue.map((val, i) => val ?? defaults[i + 3] ?? null);
    return { red, blue };
  }, [teams, teamMap, sandboxRed, sandboxBlue]);

  const activeRedNums = useMemo(
    () =>
      mode === "scheduled"
        ? (selectedMatch?.redTeams ?? [])
        : effectiveSandbox.red.filter((n): n is number => n !== null),
    [mode, selectedMatch, effectiveSandbox.red],
  );
  const activeBlueNums = useMemo(
    () =>
      mode === "scheduled"
        ? (selectedMatch?.blueTeams ?? [])
        : effectiveSandbox.blue.filter((n): n is number => n !== null),
    [mode, selectedMatch, effectiveSandbox.blue],
  );

  const prediction = useMemo(() => {
    if (activeRedNums.length === 0 && activeBlueNums.length === 0) return null;
    return predictMatch({
      red: activeRedNums.map((n) => toPredictionInput(n, teamMap)),
      blue: activeBlueNums.map((n) => toPredictionInput(n, teamMap)),
      priorK,
      eventAvgRobot,
    });
  }, [activeRedNums, activeBlueNums, teamMap, priorK, eventAvgRobot]);

  const duplicateTeams = useMemo(() => {
    if (mode !== "sandbox") return [];
    const seen = new Set<number>();
    const dups = new Set<number>();
    for (const n of [...activeRedNums, ...activeBlueNums]) {
      if (seen.has(n)) dups.add(n);
      seen.add(n);
    }
    return [...dups];
  }, [mode, activeRedNums, activeBlueNums]);

  if (event === null) {
    return (
      <p className="text-[15px] text-muted-foreground">
        {tr("No active event.", "当前无激活赛事。")}
      </p>
    );
  }
  if (event === undefined || teams === undefined || matches === undefined) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <Skeleton className="h-9 w-64" />
          <Skeleton className="h-10 w-60 rounded-lg" />
        </div>
        <Skeleton className="h-56 w-full rounded-xl" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  const redHas5515 = activeRedNums.includes(TEAM_NUMBER);
  const blueHas5515 = activeBlueNums.includes(TEAM_NUMBER);
  const hasPlayedScore =
    mode === "scheduled" &&
    selectedMatch !== null &&
    selectedMatch.redScore != null &&
    selectedMatch.blueScore != null;

  const actualWinner = hasPlayedScore
    ? selectedMatch.winningAlliance ??
      (selectedMatch.redScore! > selectedMatch.blueScore!
        ? "red"
        : selectedMatch.blueScore! > selectedMatch.redScore!
          ? "blue"
          : "tie")
    : null;
  const predictedWinner =
    prediction && prediction.delta !== 0
      ? prediction.delta > 0
        ? "red"
        : "blue"
      : null;

  const selectScheduledMatch = (matchKey: string) => {
    setManualMatchKey(matchKey);
    const next = new URLSearchParams(searchParams);
    next.set("match", matchKey);
    setSearchParams(next, { replace: true });
  };

  const updateSandboxSlot = (
    alliance: "red" | "blue",
    index: number,
    value: number,
  ) => {
    const base =
      alliance === "red"
        ? [...effectiveSandbox.red]
        : [...effectiveSandbox.blue];
    base[index] = value;
    if (alliance === "red") setSandboxRed(base);
    else setSandboxBlue(base);
  };

  const swapSandboxAlliances = () => {
    setSandboxRed([...effectiveSandbox.blue]);
    setSandboxBlue([...effectiveSandbox.red]);
  };

  const sourceLabel = (source: "hybrid" | "scout" | "epa" | "none") => {
    switch (source) {
      case "hybrid":
        return tr("Hybrid", "融合");
      case "scout":
        return tr("Scout", "侦察");
      case "epa":
        return "EPA";
      case "none":
        return tr("Avg", "均值");
    }
  };

  const formatTeamOption = (teamNumber: number) => {
    const t = teamMap.get(teamNumber);
    return t?.nickname ? `${teamNumber} · ${t.nickname}` : `${teamNumber}`;
  };

  const scoreboardTitle =
    mode === "scheduled" && selectedMatch
      ? formatMatchLabel(
          selectedMatch.compLevel,
          selectedMatch.setNumber,
          selectedMatch.matchNumber,
        )
      : tr("Custom 3v3 sandbox", "自定义 3v3 沙盒");

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-5">
        <div className="min-w-0">
          <h1 className="font-display text-[clamp(1.75rem,3vw,2.25rem)] leading-[1.1] font-bold text-foreground">
            {tr("Hybrid match predictor", "混合比赛预测器")}
          </h1>
          <p className="mt-1.5 text-[13px] text-muted-foreground">
            {tr(
              "Blends 5515 scouted scores with Statbotics EPA using n/(n+k).",
              "按样本权重 n/(n+k) 融合 5515 侦察分与 Statbotics EPA。",
            )}
          </p>
        </div>

        <div
          role="group"
          aria-label={tr("Predictor mode", "预测模式")}
          className="bp-segmented w-full sm:w-auto"
        >
          <button
            type="button"
            className="bp-segmented-item"
            aria-pressed={mode === "scheduled"}
            data-active={mode === "scheduled" ? "true" : "false"}
            onClick={() => setMode("scheduled")}
          >
            {tr("Scheduled match", "赛程比赛")}
          </button>
          <button
            type="button"
            className="bp-segmented-item"
            aria-pressed={mode === "sandbox"}
            data-active={mode === "sandbox" ? "true" : "false"}
            onClick={() => setMode("sandbox")}
          >
            {tr("Custom 3v3", "自定义 3v3")}
          </button>
        </div>
      </header>

      {mode === "scheduled" ? (
        <section aria-label={tr("Match selection", "选择场次")} className="space-y-3">
          {matches.length === 0 ? (
            <p className="border-y border-border py-6 text-[15px] text-muted-foreground">
              {tr(
                "No matches imported yet. Switch to Custom 3v3 to model matchups.",
                "尚未导入赛程，请切换至自定义 3v3 模拟对阵。",
              )}
            </p>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-4">
                <div className="min-w-60 flex-1">
                  <Select
                    value={selectedMatch?.matchKey ?? ""}
                    onValueChange={(val) => {
                      if (typeof val === "string" && val) {
                        selectScheduledMatch(val);
                      }
                    }}
                  >
                    <SelectTrigger className="w-full text-[13px]">
                      <SelectValue>
                        {selectedMatch
                          ? `${formatMatchLabel(
                              selectedMatch.compLevel,
                              selectedMatch.setNumber,
                              selectedMatch.matchNumber,
                            )} · ${selectedMatch.redTeams.join(", ")} vs ${selectedMatch.blueTeams.join(", ")}${
                              selectedMatch.hasTeam5515 ? " (5515)" : ""
                            }`
                          : tr("Select a match", "选择比赛")}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {filteredMatches.map((m) => (
                        <SelectItem key={m.matchKey} value={m.matchKey}>
                          <span className="flex items-center gap-2 text-[13px] tabular-nums">
                            <span className="font-semibold">
                              {formatMatchLabel(
                                m.compLevel,
                                m.setNumber,
                                m.matchNumber,
                              )}
                            </span>
                            <span className="text-alliance-red">
                              {m.redTeams.join(" ")}
                            </span>
                            <span className="text-muted-foreground">vs</span>
                            <span className="text-alliance-blue">
                              {m.blueTeams.join(" ")}
                            </span>
                            {m.hasTeam5515 && (
                              <span className="font-semibold text-amber-700 dark:text-bp-gold">
                                5515
                              </span>
                            )}
                            {m.redScore != null && m.blueScore != null && (
                              <span className="text-muted-foreground">
                                ({m.redScore}-{m.blueScore})
                              </span>
                            )}
                          </span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex items-center gap-2.5">
                  <Switch
                    id="only-5515-filter"
                    checked={only5515}
                    onCheckedChange={setOnly5515}
                  />
                  <Label
                    htmlFor="only-5515-filter"
                    className="cursor-pointer text-[13px] font-medium"
                  >
                    {tr("5515 matches only", "仅看 5515 场次")}
                  </Label>
                </div>
              </div>

              {matches5515.length > 0 && (
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="text-[13px] text-muted-foreground">
                    {tr("5515 quick pick:", "5515 快捷切换：")}
                  </span>
                  <div className="bp-segmented max-w-full overflow-x-auto">
                    {matches5515.map((m) => {
                      const active = selectedMatch?.matchKey === m.matchKey;
                      return (
                        <button
                          key={m.matchKey}
                          type="button"
                          className="bp-segmented-item flex-none tabular-nums"
                          aria-pressed={active}
                          data-active={active ? "true" : "false"}
                          onClick={() => selectScheduledMatch(m.matchKey)}
                        >
                          {formatMatchLabel(
                            m.compLevel,
                            m.setNumber,
                            m.matchNumber,
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      ) : (
        <section
          aria-label={tr("Custom 3v3 teams", "自定义 3v3 阵容")}
          className="space-y-3 border-b border-border pb-6"
        >
          <div className="grid gap-6 md:grid-cols-[1fr_auto_1fr] md:items-center">
            <div className="space-y-2.5 border-l-2 border-l-alliance-red pl-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[15px] font-semibold text-alliance-red">
                  {tr("Red alliance", "红方联盟")}
                </span>
                {redHas5515 && (
                  <span className="text-[13px] font-semibold text-amber-700 tabular-nums dark:text-bp-gold">
                    {tr("5515 assigned", "含 5515")}
                  </span>
                )}
              </div>
              {[0, 1, 2].map((i) => (
                <Select
                  key={`red-${i}`}
                  value={
                    effectiveSandbox.red[i] != null
                      ? String(effectiveSandbox.red[i])
                      : ""
                  }
                  onValueChange={(val) => {
                    const num = Number(val);
                    if (Number.isFinite(num) && num > 0) {
                      updateSandboxSlot("red", i, num);
                    }
                  }}
                >
                  <SelectTrigger className="w-full bg-card text-[13px]">
                    <SelectValue>
                      {effectiveSandbox.red[i] != null
                        ? formatTeamOption(effectiveSandbox.red[i]!)
                        : tr(`Red ${i + 1}`, `红方 ${i + 1}`)}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {teams.map((t) => (
                      <SelectItem key={t.number} value={String(t.number)}>
                        {t.number} · {t.nickname}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ))}
            </div>

            <div className="flex justify-center gap-2 md:flex-col">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="text-[13px]"
                onClick={swapSandboxAlliances}
                aria-label={tr("Swap alliances", "互换红蓝方")}
              >
                <ArrowLeftRight className="size-4" />
                {tr("Swap", "互换")}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="text-[13px]"
                onClick={() => {
                  setSandboxRed([null, null, null]);
                  setSandboxBlue([null, null, null]);
                }}
                aria-label={tr("Reset sandbox", "重置沙盒")}
              >
                <RotateCcw className="size-4" />
                {tr("Reset", "重置")}
              </Button>
            </div>

            <div className="space-y-2.5 border-l-2 border-l-alliance-blue pl-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[15px] font-semibold text-alliance-blue">
                  {tr("Blue alliance", "蓝方联盟")}
                </span>
                {blueHas5515 && (
                  <span className="text-[13px] font-semibold text-amber-700 tabular-nums dark:text-bp-gold">
                    {tr("5515 assigned", "含 5515")}
                  </span>
                )}
              </div>
              {[0, 1, 2].map((i) => (
                <Select
                  key={`blue-${i}`}
                  value={
                    effectiveSandbox.blue[i] != null
                      ? String(effectiveSandbox.blue[i])
                      : ""
                  }
                  onValueChange={(val) => {
                    const num = Number(val);
                    if (Number.isFinite(num) && num > 0) {
                      updateSandboxSlot("blue", i, num);
                    }
                  }}
                >
                  <SelectTrigger className="w-full bg-card text-[13px]">
                    <SelectValue>
                      {effectiveSandbox.blue[i] != null
                        ? formatTeamOption(effectiveSandbox.blue[i]!)
                        : tr(`Blue ${i + 1}`, `蓝方 ${i + 1}`)}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {teams.map((t) => (
                      <SelectItem key={t.number} value={String(t.number)}>
                        {t.number} · {t.nickname}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ))}
            </div>
          </div>

          {duplicateTeams.length > 0 && (
            <p className="text-[13px] font-medium text-amber-800 dark:text-bp-gold">
              {tr(
                `Warning: duplicate team selected (${duplicateTeams.join(", ")}).`,
                `提示：重复选择了队伍（${duplicateTeams.join("、")}）。`,
              )}
            </p>
          )}
        </section>
      )}

      {prediction && (
        <div className="space-y-10">
          <section
            aria-label={tr("Projection scoreboard", "预测计分板")}
            className="overflow-hidden rounded-xl border border-white/10 bg-bp-navy text-white"
          >
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-white/10 px-5 py-3.5 sm:px-6">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <h2 className="font-display text-[1.125rem] leading-tight font-semibold text-white tabular-nums">
                  {scoreboardTitle}
                </h2>
                <span className="text-[13px] text-white/70 tabular-nums">
                  Δ {prediction.delta >= 0 ? "+" : ""}
                  {prediction.delta.toFixed(1)}, σ ±
                  {prediction.sigmaDiff.toFixed(1)}
                </span>
              </div>

              {hasPlayedScore && (
                <div
                  className={cn(
                    "inline-flex items-center gap-1.5 text-[13px] font-semibold tabular-nums",
                    actualWinner === "tie"
                      ? "text-white/80"
                      : actualWinner === predictedWinner
                        ? "text-emerald-300"
                        : "text-[#ff8a93]",
                  )}
                >
                  {actualWinner === predictedWinner ? (
                    <CheckCircle2 className="size-4" />
                  ) : actualWinner !== "tie" ? (
                    <XCircle className="size-4" />
                  ) : null}
                  <span>
                    {tr("TBA final", "TBA 终场")} {selectedMatch.redScore}-
                    {selectedMatch.blueScore}
                    {actualWinner !== "tie" &&
                      (actualWinner === predictedWinner
                        ? `, ${tr("hit", "命中")}`
                        : `, ${tr("miss", "未中")}`)}
                  </span>
                </div>
              )}
            </div>

            <div className="grid sm:grid-cols-[1fr_auto_1fr]">
              <div
                className={cn(
                  "flex flex-col justify-between gap-4 border-b border-white/10 px-5 py-6 sm:border-b-0 sm:px-6",
                  redHas5515 && "border-t-2 border-t-bp-gold-on-dark",
                )}
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div className="flex items-baseline gap-2.5">
                    <span className="text-[15px] font-semibold text-[#ff8a93]">
                      {tr("Red projected", "红方预测")}
                    </span>
                    {redHas5515 && (
                      <span className="text-[13px] font-semibold text-bp-gold-on-dark">
                        {tr("5515 alliance", "5515 联盟")}
                      </span>
                    )}
                  </div>
                  <span className="text-[15px] font-semibold text-white/90 tabular-nums">
                    {(prediction.redWinProb * 100).toFixed(1)}%{" "}
                    {tr("win", "胜率")}
                  </span>
                </div>

                <div className="flex flex-wrap items-baseline justify-between gap-3">
                  <span className="font-display text-[clamp(2.5rem,5vw,3.75rem)] leading-none font-bold text-[#ff7b85] tabular-nums">
                    {prediction.red.total.toFixed(1)}
                  </span>
                  {hasPlayedScore && (
                    <span className="text-[13px] text-white/75 tabular-nums">
                      {tr("Actual", "实际")}{" "}
                      <strong className="font-semibold text-white">
                        {selectedMatch.redScore}
                      </strong>{" "}
                      ({selectedMatch.redScore! - prediction.red.total >= 0
                        ? "+"
                        : ""}
                      {(selectedMatch.redScore! - prediction.red.total).toFixed(
                        1,
                      )}
                      )
                    </span>
                  )}
                </div>

                <p className="text-[13px] text-white/75 tabular-nums">
                  {activeRedNums.map((num, idx) => (
                    <span key={`${num}-${idx}`}>
                      {idx > 0 && <span className="mx-1.5 text-white/40">·</span>}
                      <span
                        className={cn(
                          num === TEAM_NUMBER &&
                            "font-bold text-bp-gold-on-dark",
                        )}
                      >
                        {num}
                      </span>
                    </span>
                  ))}
                </p>
              </div>

              <div className="hidden w-px bg-white/10 sm:block" aria-hidden="true" />

              <div
                className={cn(
                  "flex flex-col justify-between gap-4 px-5 py-6 sm:px-6 sm:text-right",
                  blueHas5515 && "border-t-2 border-t-bp-gold-on-dark",
                )}
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2 sm:flex-row-reverse">
                  <div className="flex items-baseline gap-2.5 sm:flex-row-reverse">
                    <span className="text-[15px] font-semibold text-[#7ab0ff]">
                      {tr("Blue projected", "蓝方预测")}
                    </span>
                    {blueHas5515 && (
                      <span className="text-[13px] font-semibold text-bp-gold-on-dark">
                        {tr("5515 alliance", "5515 联盟")}
                      </span>
                    )}
                  </div>
                  <span className="text-[15px] font-semibold text-white/90 tabular-nums">
                    {(prediction.blueWinProb * 100).toFixed(1)}%{" "}
                    {tr("win", "胜率")}
                  </span>
                </div>

                <div className="flex flex-wrap items-baseline justify-between gap-3 sm:flex-row-reverse">
                  <span className="font-display text-[clamp(2.5rem,5vw,3.75rem)] leading-none font-bold text-[#70a6ff] tabular-nums">
                    {prediction.blue.total.toFixed(1)}
                  </span>
                  {hasPlayedScore && (
                    <span className="text-[13px] text-white/75 tabular-nums">
                      {tr("Actual", "实际")}{" "}
                      <strong className="font-semibold text-white">
                        {selectedMatch.blueScore}
                      </strong>{" "}
                      ({selectedMatch.blueScore! - prediction.blue.total >= 0
                        ? "+"
                        : ""}
                      {(
                        selectedMatch.blueScore! - prediction.blue.total
                      ).toFixed(1)}
                      )
                    </span>
                  )}
                </div>

                <p className="text-[13px] text-white/75 tabular-nums">
                  {activeBlueNums.map((num, idx) => (
                    <span key={`${num}-${idx}`}>
                      {idx > 0 && <span className="mx-1.5 text-white/40">·</span>}
                      <span
                        className={cn(
                          num === TEAM_NUMBER &&
                            "font-bold text-bp-gold-on-dark",
                        )}
                      >
                        {num}
                      </span>
                    </span>
                  ))}
                </p>
              </div>
            </div>

            <div className="space-y-2 border-t border-white/10 px-5 py-4 sm:px-6">
              <div className="flex items-center justify-between text-[13px] font-medium tabular-nums">
                <span className="text-[#ff8a93]">
                  {tr("Red", "红方")} {(prediction.redWinProb * 100).toFixed(1)}%
                </span>
                <span className="text-white/65">
                  {tr("Win probability", "胜率分布")}
                </span>
                <span className="text-[#7ab0ff]">
                  {tr("Blue", "蓝方")}{" "}
                  {(prediction.blueWinProb * 100).toFixed(1)}%
                </span>
              </div>
              <div className="flex h-3 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="bg-alliance-red transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                  style={{ width: `${prediction.redWinProb * 100}%` }}
                />
                <div
                  className="bg-alliance-blue transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                  style={{ width: `${prediction.blueWinProb * 100}%` }}
                />
              </div>
            </div>
          </section>

          <div className="grid gap-10 lg:grid-cols-12">
            <section className="lg:col-span-7">
              <h2 className="bp-section-title border-b border-border pb-3 text-foreground">
                {tr("Projected phase breakdown", "分阶段预测对比")}
              </h2>
              <div className="divide-y divide-border border-b border-border">
                {[
                  {
                    key: "auto",
                    label: tr("Auto", "自动阶段"),
                    red: prediction.red.auto,
                    blue: prediction.blue.auto,
                  },
                  {
                    key: "teleop",
                    label: tr("Teleop", "手动阶段"),
                    red: prediction.red.teleop,
                    blue: prediction.blue.teleop,
                  },
                  {
                    key: "endgame",
                    label: tr("Endgame", "终局阶段"),
                    red: prediction.red.endgame,
                    blue: prediction.blue.endgame,
                  },
                ].map((phase) => {
                  const sum = phase.red + phase.blue;
                  const redPct = sum > 0 ? (phase.red / sum) * 100 : 50;
                  return (
                    <div key={phase.key} className="space-y-2 py-4">
                      <div className="flex items-center justify-between text-[13px] tabular-nums">
                        <span className="font-semibold text-alliance-red">
                          {phase.red.toFixed(1)}
                        </span>
                        <span className="font-medium text-foreground">
                          {phase.label}
                        </span>
                        <span className="font-semibold text-alliance-blue">
                          {phase.blue.toFixed(1)}
                        </span>
                      </div>
                      <div className="flex h-2 w-full overflow-hidden rounded-full bg-secondary">
                        <div
                          className="bg-alliance-red transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                          style={{ width: `${redPct}%` }}
                        />
                        <div
                          className="bg-alliance-blue transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                          style={{ width: `${100 - redPct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="lg:col-span-5">
              <h2 className="bp-section-title border-b border-border pb-3 text-foreground">
                {tr("Prior k sensitivity", "先验系数 k 灵敏度")}
              </h2>
              <div className="space-y-4 border-b border-border py-5">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5">
                    <Label
                      htmlFor="prior-k-slider"
                      className="text-[15px] font-medium text-foreground"
                    >
                      {tr("EPA prior weight", "EPA 先验权重")}
                    </Label>
                    <Tooltip>
                      <TooltipTrigger
                        render={
                          <button
                            type="button"
                            aria-label={tr(
                              "About prior k",
                              "关于先验系数 k",
                            )}
                            className="inline-flex size-5 items-center justify-center rounded-full text-muted-foreground transition-[color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:text-foreground"
                          />
                        }
                      >
                        <Info className="size-4" />
                      </TooltipTrigger>
                      <TooltipContent className="text-[13px]">
                        {tr(
                          "At n matches, scouts get weight n/(n+k) and Statbotics EPA gets k/(n+k). Lower k trusts 5515 scouts faster.",
                          "打满 n 场后，侦察权重为 n/(n+k)，EPA 权重为 k/(n+k)。调低 k 会更早信任 5515 侦察数据。",
                        )}
                      </TooltipContent>
                    </Tooltip>
                  </span>
                  <span className="font-display text-[1.5rem] leading-none font-bold text-primary tabular-nums">
                    k = {priorK.toFixed(1)}
                  </span>
                </div>
                <Slider
                  id="prior-k-slider"
                  min={0}
                  max={10}
                  step={0.5}
                  value={[priorK]}
                  onValueChange={(val) => {
                    const next = Array.isArray(val) ? val[0] : val;
                    if (typeof next === "number") setPriorK(next);
                  }}
                />
                <div className="flex justify-between text-[13px] text-muted-foreground">
                  <span>{tr("Trust scouts (k=0)", "信任侦察 (k=0)")}</span>
                  <span>{tr("Trust EPA (k=10)", "信任 EPA (k=10)")}</span>
                </div>
                <p className="text-[13px] text-muted-foreground">
                  {tr(
                    "Each team blends scouted data at weight n/(n+k) with Statbotics EPA.",
                    "每支队伍按 n/(n+k) 的侦察权重与 Statbotics EPA 加权融合。",
                  )}
                </p>
              </div>
            </section>
          </div>

          <section>
            <h2 className="bp-section-title border-b border-border pb-3 text-foreground">
              {tr("Per-robot contributions", "单车得分贡献明细")}
            </h2>
            <div className="overflow-x-auto border-b border-border">
              <table className="w-full min-w-[760px] text-[13px]">
                <thead className="border-b border-border text-muted-foreground">
                  <tr>
                    <th className="py-3 pr-4 text-left font-medium">
                      {tr("Team", "队伍")}
                    </th>
                    <th className="px-3 py-3 text-left font-medium">
                      {tr("Alliance", "联盟")}
                    </th>
                    <th className="px-3 py-3 text-right font-medium">
                      {tr("Matches", "场次")}
                    </th>
                    <th className="px-3 py-3 text-left font-medium">
                      {tr("Source", "来源")}
                    </th>
                    <th className="px-3 py-3 text-right font-medium">
                      {tr("Weight", "权重")}
                    </th>
                    <th className="px-3 py-3 text-right font-medium">
                      {tr("Auto", "自动")}
                    </th>
                    <th className="px-3 py-3 text-right font-medium">
                      {tr("Teleop", "手动")}
                    </th>
                    <th className="px-3 py-3 text-right font-medium">
                      {tr("Endgame", "终局")}
                    </th>
                    <th className="px-3 py-3 text-right font-medium">
                      {tr("Total", "总分")}
                    </th>
                    <th className="py-3 pl-3 text-right font-medium">SD</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {[
                    ...prediction.red.robots.map((r) => ({
                      robot: r,
                      alliance: "red" as const,
                    })),
                    ...prediction.blue.robots.map((r) => ({
                      robot: r,
                      alliance: "blue" as const,
                    })),
                  ].map(({ robot, alliance }, idx) => {
                    const team = teamMap.get(robot.teamNumber);
                    const n = team?.stats.scoutedMatchCount ?? 0;
                    const is5515 = robot.teamNumber === TEAM_NUMBER;
                    return (
                      <tr
                        key={`${alliance}-${robot.teamNumber}-${idx}`}
                        className={cn(
                          is5515 && "bg-bp-gold/10",
                          idx === prediction.red.robots.length &&
                            "border-t-2 border-t-border",
                        )}
                      >
                        <td className="py-3 pr-4">
                          <div className="flex items-center gap-2">
                            <span
                              className={cn(
                                "font-bold tabular-nums",
                                is5515
                                  ? "text-amber-800 dark:text-bp-gold"
                                  : "text-foreground",
                              )}
                            >
                              {robot.teamNumber}
                            </span>
                            {robot.nickname && (
                              <span className="max-w-44 truncate text-muted-foreground">
                                {robot.nickname}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          <span
                            className={cn(
                              "font-medium",
                              alliance === "red"
                                ? "text-alliance-red"
                                : "text-alliance-blue",
                            )}
                          >
                            {alliance === "red"
                              ? tr("Red", "红方")
                              : tr("Blue", "蓝方")}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-right text-muted-foreground tabular-nums">
                          {n}
                        </td>
                        <td className="px-3 py-3">
                          <span className={SOURCE_TEXT_CLASS[robot.source]}>
                            {sourceLabel(robot.source)}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-right text-muted-foreground tabular-nums">
                          {Math.round(robot.scoutWeight * 100)}%
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums">
                          {robot.auto.toFixed(1)}
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums">
                          {robot.teleop.toFixed(1)}
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums">
                          {robot.endgame.toFixed(1)}
                        </td>
                        <td className="px-3 py-3 text-right font-semibold text-foreground tabular-nums">
                          {robot.total.toFixed(1)}
                        </td>
                        <td className="py-3 pl-3 text-right text-muted-foreground tabular-nums">
                          ±{robot.sd.toFixed(1)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
