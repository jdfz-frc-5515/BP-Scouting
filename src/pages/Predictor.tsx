import { useQuery } from "convex/react";
import { ArrowLeftRight, CheckCircle2, RotateCcw, XCircle } from "lucide-react";
import { useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { api } from "../../convex/_generated/api";
import {
  predictMatch,
  type TeamPredictionInput,
  type TeamStats,
} from "../../convex/lib/analytics";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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

const SOURCE_STYLE: Record<
  "hybrid" | "scout" | "epa" | "none",
  string
> = {
  hybrid: "bg-bp-blue/15 text-bp-blue border-bp-blue/30",
  scout: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
  epa: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
  none: "bg-muted text-muted-foreground border-border",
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
      <p className="text-muted-foreground">
        {tr("No active event.", "当前无激活赛事。")}
      </p>
    );
  }
  if (event === undefined || teams === undefined || matches === undefined) {
    return <Skeleton className="h-72 w-full" />;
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
      alliance === "red" ? [...effectiveSandbox.red] : [...effectiveSandbox.blue];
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

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">
            {tr("Hybrid Match Predictor", "混合比赛预测器")}
          </h1>
          <p className="text-sm text-muted-foreground">
            {tr(
              "Blends 5515 scouted scores with Statbotics EPA weighted by sample size n/(n+k).",
              "按样本量权重 n/(n+k) 融合 5515 侦察分与 Statbotics EPA。",
            )}
          </p>
        </div>

        <Card className="w-full py-2.5 sm:w-72">
          <CardContent className="space-y-1.5 px-3.5">
            <div className="flex items-center justify-between text-xs">
              <Label htmlFor="prior-k-slider" className="font-medium">
                {tr("Prior k (EPA weight)", "先验系数 k (EPA 权重)")}
              </Label>
              <span className="font-mono font-bold tabular-nums text-bp-blue">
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
            <div className="flex justify-between text-[11px] text-muted-foreground">
              <span>{tr("Trust scouts", "信任侦察")}</span>
              <span>{tr("Trust EPA", "信任 EPA")}</span>
            </div>
          </CardContent>
        </Card>
      </div>

      <Tabs
        value={mode}
        onValueChange={(v) => {
          if (v === "scheduled" || v === "sandbox") setMode(v);
        }}
      >
        <TabsList>
          <TabsTrigger value="scheduled">
            {tr("Scheduled Match", "赛程比赛")}
          </TabsTrigger>
          <TabsTrigger value="sandbox">
            {tr("Custom 3v3 Sandbox", "自定义 3v3 沙盒")}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="scheduled" className="space-y-3 pt-2">
          {matches.length === 0 ? (
            <Card>
              <CardContent className="py-6 text-center text-sm text-muted-foreground">
                {tr(
                  "No matches imported yet. Try the Custom 3v3 Sandbox tab.",
                  "尚未导入赛程，可先使用自定义 3v3 沙盒。",
                )}
              </CardContent>
            </Card>
          ) : (
            <Card className="py-3">
              <CardContent className="space-y-3 px-4">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="min-w-60 flex-1">
                    <Select
                      value={selectedMatch?.matchKey ?? ""}
                      onValueChange={(val) => {
                        if (typeof val === "string" && val) {
                          selectScheduledMatch(val);
                        }
                      }}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue>
                          {selectedMatch
                            ? `${formatMatchLabel(
                                selectedMatch.compLevel,
                                selectedMatch.setNumber,
                                selectedMatch.matchNumber,
                              )} · ${selectedMatch.redTeams.join(", ")} vs ${selectedMatch.blueTeams.join(", ")}${
                                selectedMatch.hasTeam5515 ? " ★" : ""
                              }`
                            : tr("Select a match", "选择比赛")}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {filteredMatches.map((m) => (
                          <SelectItem key={m.matchKey} value={m.matchKey}>
                            <span className="flex items-center gap-2 tabular-nums">
                              <span className="font-semibold">
                                {formatMatchLabel(
                                  m.compLevel,
                                  m.setNumber,
                                  m.matchNumber,
                                )}
                              </span>
                              <span className="text-red-600 dark:text-red-400">
                                {m.redTeams.join(" ")}
                              </span>
                              <span className="text-muted-foreground">vs</span>
                              <span className="text-blue-600 dark:text-blue-400">
                                {m.blueTeams.join(" ")}
                              </span>
                              {m.hasTeam5515 && (
                                <Badge className="bg-bp-gold px-1 text-[10px] text-bp-navy hover:bg-bp-gold">
                                  5515
                                </Badge>
                              )}
                              {m.redScore != null && m.blueScore != null && (
                                <span className="text-xs text-muted-foreground">
                                  ({m.redScore}-{m.blueScore})
                                </span>
                              )}
                            </span>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="flex items-center gap-2">
                    <Switch
                      id="only-5515-filter"
                      checked={only5515}
                      onCheckedChange={setOnly5515}
                    />
                    <Label
                      htmlFor="only-5515-filter"
                      className="cursor-pointer text-xs font-medium"
                    >
                      {tr("5515 matches only", "仅看 5515 场次")}
                    </Label>
                  </div>
                </div>

                {matches5515.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="mr-1 text-xs text-muted-foreground">
                      {tr("5515 Quick Pick:", "5515 快捷切换：")}
                    </span>
                    {matches5515.map((m) => {
                      const active = selectedMatch?.matchKey === m.matchKey;
                      return (
                        <Button
                          key={m.matchKey}
                          size="xs"
                          variant={active ? "default" : "outline"}
                          className={cn(
                            active &&
                              "bg-bp-gold text-bp-navy hover:bg-bp-gold/90",
                          )}
                          onClick={() => selectScheduledMatch(m.matchKey)}
                        >
                          {formatMatchLabel(
                            m.compLevel,
                            m.setNumber,
                            m.matchNumber,
                          )}
                        </Button>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="sandbox" className="space-y-3 pt-2">
          <Card className="py-3">
            <CardContent className="space-y-3 px-4">
              <div className="grid gap-3 md:grid-cols-[1fr_auto_1fr] md:items-center">
                <div className="space-y-2 rounded-lg border border-red-500/30 bg-red-500/5 p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wide text-red-600 dark:text-red-400">
                      {tr("Red Alliance", "红方联盟")}
                    </span>
                    {redHas5515 && (
                      <Badge className="bg-bp-gold px-1.5 text-[10px] font-bold text-bp-navy hover:bg-bp-gold">
                        5515
                      </Badge>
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
                      <SelectTrigger className="w-full bg-background">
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
                    onClick={swapSandboxAlliances}
                    aria-label={tr("Swap alliances", "互换红蓝方")}
                  >
                    <ArrowLeftRight className="size-4" />
                    <span className="md:hidden">{tr("Swap", "互换")}</span>
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setSandboxRed([null, null, null]);
                      setSandboxBlue([null, null, null]);
                    }}
                    aria-label={tr("Reset sandbox", "重置沙盒")}
                  >
                    <RotateCcw className="size-4" />
                    <span className="md:hidden">{tr("Reset", "重置")}</span>
                  </Button>
                </div>

                <div className="space-y-2 rounded-lg border border-blue-500/30 bg-blue-500/5 p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wide text-blue-600 dark:text-blue-400">
                      {tr("Blue Alliance", "蓝方联盟")}
                    </span>
                    {blueHas5515 && (
                      <Badge className="bg-bp-gold px-1.5 text-[10px] font-bold text-bp-navy hover:bg-bp-gold">
                        5515
                      </Badge>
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
                      <SelectTrigger className="w-full bg-background">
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
                <p className="text-xs font-medium text-amber-600 dark:text-amber-400">
                  {tr(
                    `Warning: duplicate team selected (${duplicateTeams.join(", ")}).`,
                    `提示：重复选择了队伍（${duplicateTeams.join("、")}）。`,
                  )}
                </p>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {prediction && (
        <div className="space-y-4">
          <div className="grid gap-3 md:grid-cols-2">
            <Card
              className={cn(
                "border-red-500/40 bg-red-500/5",
                redHas5515 && "ring-2 ring-bp-gold",
              )}
            >
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="flex items-center gap-2 text-sm font-bold text-red-700 dark:text-red-300">
                    <span>{tr("Red Projected", "红方预测")}</span>
                    {redHas5515 && (
                      <Badge className="bg-bp-gold px-1.5 text-[10px] font-bold text-bp-navy hover:bg-bp-gold">
                        {tr("5515 Alliance", "5515 联盟")}
                      </Badge>
                    )}
                  </CardTitle>
                  <Badge variant="outline" className="tabular-nums">
                    {(prediction.redWinProb * 100).toFixed(1)}%{" "}
                    {tr("win", "胜率")}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-4xl font-extrabold tabular-nums text-red-600 dark:text-red-400">
                    {prediction.red.total.toFixed(1)}
                  </span>
                  {hasPlayedScore && (
                    <span className="text-sm text-muted-foreground tabular-nums">
                      {tr("Actual", "实际")}:{" "}
                      <strong className="text-foreground">
                        {selectedMatch.redScore}
                      </strong>{" "}
                      ({selectedMatch.redScore! - prediction.red.total >= 0 ? "+" : ""}
                      {(selectedMatch.redScore! - prediction.red.total).toFixed(1)})
                    </span>
                  )}
                </div>
                <p className="text-xs text-muted-foreground tabular-nums">
                  {activeRedNums.join(" · ")}
                </p>
              </CardContent>
            </Card>

            <Card
              className={cn(
                "border-blue-500/40 bg-blue-500/5",
                blueHas5515 && "ring-2 ring-bp-gold",
              )}
            >
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="flex items-center gap-2 text-sm font-bold text-blue-700 dark:text-blue-300">
                    <span>{tr("Blue Projected", "蓝方预测")}</span>
                    {blueHas5515 && (
                      <Badge className="bg-bp-gold px-1.5 text-[10px] font-bold text-bp-navy hover:bg-bp-gold">
                        {tr("5515 Alliance", "5515 联盟")}
                      </Badge>
                    )}
                  </CardTitle>
                  <Badge variant="outline" className="tabular-nums">
                    {(prediction.blueWinProb * 100).toFixed(1)}%{" "}
                    {tr("win", "胜率")}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-4xl font-extrabold tabular-nums text-blue-600 dark:text-blue-400">
                    {prediction.blue.total.toFixed(1)}
                  </span>
                  {hasPlayedScore && (
                    <span className="text-sm text-muted-foreground tabular-nums">
                      {tr("Actual", "实际")}:{" "}
                      <strong className="text-foreground">
                        {selectedMatch.blueScore}
                      </strong>{" "}
                      ({selectedMatch.blueScore! - prediction.blue.total >= 0 ? "+" : ""}
                      {(selectedMatch.blueScore! - prediction.blue.total).toFixed(1)})
                    </span>
                  )}
                </div>
                <p className="text-xs text-muted-foreground tabular-nums">
                  {activeBlueNums.join(" · ")}
                </p>
              </CardContent>
            </Card>
          </div>

          <Card className="py-3">
            <CardContent className="space-y-2 px-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-red-600 dark:text-red-400 tabular-nums">
                  {tr("Red", "红方")} {(prediction.redWinProb * 100).toFixed(1)}%
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-muted-foreground tabular-nums">
                    Δ {prediction.delta >= 0 ? "+" : ""}
                    {prediction.delta.toFixed(1)} · σ ±
                    {prediction.sigmaDiff.toFixed(1)}
                  </span>
                  {hasPlayedScore && (
                    <Badge
                      variant={
                        actualWinner === "tie"
                          ? "secondary"
                          : actualWinner === predictedWinner
                            ? "default"
                            : "destructive"
                      }
                      className="gap-1 tabular-nums"
                    >
                      {actualWinner === predictedWinner ? (
                        <CheckCircle2 className="size-3" />
                      ) : actualWinner !== "tie" ? (
                        <XCircle className="size-3" />
                      ) : null}
                      {tr("TBA Final", "TBA 终场")} {selectedMatch.redScore}–
                      {selectedMatch.blueScore}
                      {actualWinner !== "tie" &&
                        (actualWinner === predictedWinner
                          ? ` · ${tr("Hit", "命中")}`
                          : ` · ${tr("Miss", "未中")}`)}
                    </Badge>
                  )}
                </div>
                <span className="font-semibold text-blue-600 dark:text-blue-400 tabular-nums">
                  {tr("Blue", "蓝方")} {(prediction.blueWinProb * 100).toFixed(1)}%
                </span>
              </div>
              <div className="flex h-4 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="bg-red-500 transition-all duration-300"
                  style={{ width: `${prediction.redWinProb * 100}%` }}
                />
                <div
                  className="bg-blue-500 transition-all duration-300"
                  style={{ width: `${prediction.blueWinProb * 100}%` }}
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">
                {tr("Projected Phase Breakdown", "分阶段预测对比")}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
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
                  <div key={phase.key} className="space-y-1">
                    <div className="flex items-center justify-between text-xs tabular-nums">
                      <span className="font-semibold text-red-600 dark:text-red-400">
                        {phase.red.toFixed(1)}
                      </span>
                      <span className="font-medium text-foreground">
                        {phase.label}
                      </span>
                      <span className="font-semibold text-blue-600 dark:text-blue-400">
                        {phase.blue.toFixed(1)}
                      </span>
                    </div>
                    <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className="bg-red-500/85 transition-all duration-300"
                        style={{ width: `${redPct}%` }}
                      />
                      <div
                        className="bg-blue-500/85 transition-all duration-300"
                        style={{ width: `${100 - redPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">
                {tr("Per-Robot Contributions", "单车得分贡献明细")}
              </CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto px-0 pb-2">
              <table className="w-full min-w-[640px] text-sm">
                <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2 text-left font-medium">
                      {tr("Team", "队伍")}
                    </th>
                    <th className="px-2 py-2 text-center font-medium">n</th>
                    <th className="px-2 py-2 text-center font-medium">
                      {tr("Source", "来源")}
                    </th>
                    <th className="px-2 py-2 text-right font-medium">
                      {tr("w_s", "侦察权重")}
                    </th>
                    <th className="px-2 py-2 text-right font-medium">
                      {tr("Auto", "自动")}
                    </th>
                    <th className="px-2 py-2 text-right font-medium">
                      {tr("Teleop", "手动")}
                    </th>
                    <th className="px-2 py-2 text-right font-medium">
                      {tr("Endgame", "终局")}
                    </th>
                    <th className="px-2 py-2 text-right font-medium">
                      {tr("Total", "总分")}
                    </th>
                    <th className="px-4 py-2 text-right font-medium">±SD</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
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
                            "border-t-2 border-border",
                        )}
                      >
                        <td className="px-4 py-2">
                          <div className="flex items-center gap-2">
                            <span
                              className={cn(
                                "size-2.5 shrink-0 rounded-full",
                                alliance === "red"
                                  ? "bg-red-500"
                                  : "bg-blue-500",
                              )}
                            />
                            <span className="font-bold tabular-nums">
                              {robot.teamNumber}
                            </span>
                            {is5515 && (
                              <Badge className="bg-bp-gold px-1 text-[10px] font-bold text-bp-navy hover:bg-bp-gold">
                                5515
                              </Badge>
                            )}
                            {robot.nickname && (
                              <span className="max-w-36 truncate text-xs text-muted-foreground">
                                {robot.nickname}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-2 py-2 text-center tabular-nums text-muted-foreground">
                          {n}
                        </td>
                        <td className="px-2 py-2 text-center">
                          <Badge
                            variant="outline"
                            className={cn(
                              "px-1.5 text-[11px]",
                              SOURCE_STYLE[robot.source],
                            )}
                          >
                            {sourceLabel(robot.source)}
                          </Badge>
                        </td>
                        <td className="px-2 py-2 text-right font-mono text-xs tabular-nums">
                          {Math.round(robot.scoutWeight * 100)}%
                        </td>
                        <td className="px-2 py-2 text-right tabular-nums">
                          {robot.auto.toFixed(1)}
                        </td>
                        <td className="px-2 py-2 text-right tabular-nums">
                          {robot.teleop.toFixed(1)}
                        </td>
                        <td className="px-2 py-2 text-right tabular-nums">
                          {robot.endgame.toFixed(1)}
                        </td>
                        <td className="px-2 py-2 text-right font-bold tabular-nums">
                          {robot.total.toFixed(1)}
                        </td>
                        <td className="px-4 py-2 text-right text-xs text-muted-foreground tabular-nums">
                          ±{robot.sd.toFixed(1)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
