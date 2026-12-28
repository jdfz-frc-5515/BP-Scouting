import {
  TEAM_NUMBER,
  allMatchFields,
  computeFieldPoints,
  computeMatchPoints,
  type CompLevel,
  type MetricValue,
} from "../gameConfig";

export type SummaryStats = {
  avg: number;
  median: number;
  min: number;
  max: number;
  sd: number | null;
};

export type AnalyticsReportInput = {
  matchKey: string;
  compLevel: CompLevel;
  matchNumber: number;
  sortOrder: number;
  alliance: "red" | "blue";
  claimRole: "primary" | "secondary";
  status: "claimed" | "submitted";
  metrics: Record<string, MetricValue>;
  playedDefense: boolean;
  driverRating: number;
  defenseRating?: number;
  tags: string[];
  updatedAt: number;
};

export type MatchHistoryPoint = {
  matchKey: string;
  compLevel: CompLevel;
  matchNumber: number;
  sortOrder: number;
  alliance: "red" | "blue";
  autoPts: number;
  teleopPts: number;
  endgamePts: number;
  totalPts: number;
  driverRating: number;
  defenseRating: number | null;
  playedDefense: boolean;
  claimRole: "primary" | "secondary";
  sourceCount: number;
};

export type TeamStats = {
  scoutedMatchCount: number;
  rawReportCount: number;
  totalPts: SummaryStats | null;
  autoPts: SummaryStats | null;
  teleopPts: SummaryStats | null;
  endgamePts: SummaryStats | null;
  fieldAvgs: Record<string, number>;
  climbSuccessRate: number | null;
  avgDriverRating: number | null;
  avgDefenseRating: number | null;
  defensePlayRate: number | null;
  tagCounts: Record<string, number>;
  matchHistory: MatchHistoryPoint[];
};

export type TeamPredictionInput = {
  teamNumber: number;
  nickname?: string;
  stats: TeamStats;
  epaTotal?: number | null;
  epaAuto?: number | null;
  epaTeleop?: number | null;
  epaEndgame?: number | null;
};

export type RobotProjection = {
  teamNumber: number;
  nickname?: string;
  auto: number;
  teleop: number;
  endgame: number;
  total: number;
  sd: number;
  scoutWeight: number;
  epaWeight: number;
  source: "hybrid" | "scout" | "epa" | "none";
};

export type AllianceProjection = {
  auto: number;
  teleop: number;
  endgame: number;
  total: number;
  robots: RobotProjection[];
};

export type PredictMatchInput = {
  red: readonly TeamPredictionInput[];
  blue: readonly TeamPredictionInput[];
  priorK?: number;
  eventAvgRobot?: { auto: number; teleop: number; endgame: number; total: number };
};

export type MatchPrediction = {
  red: AllianceProjection;
  blue: AllianceProjection;
  delta: number;
  sigmaDiff: number;
  redWinProb: number;
  blueWinProb: number;
  priorK: number;
};

export type PartnerWeights = {
  auto: number;
  teleop: number;
  endgame: number;
  consistency: number;
  defense: number;
  synergy: number;
};

export const DEFAULT_PARTNER_WEIGHTS: PartnerWeights = {
  auto: 0.2,
  teleop: 0.25,
  endgame: 0.2,
  consistency: 0.15,
  defense: 0.05,
  synergy: 0.15,
};

export type PartnerCandidateInput = TeamPredictionInput & {
  tier?: string | null;
};

export type RankPartnersInput = {
  teams: readonly PartnerCandidateInput[];
  captainTeamNumber?: number;
  weights?: Partial<PartnerWeights>;
  excludedTeamNumbers?: readonly number[];
  hideDnp?: boolean;
  priorK?: number;
};

export type RankedPartner = {
  teamNumber: number;
  nickname?: string;
  tier: string | null;
  score: number;
  blended: { auto: number; teleop: number; endgame: number; total: number };
  breakdown: {
    auto: number;
    teleop: number;
    endgame: number;
    consistency: number;
    defense: number;
    synergy: number;
    reliabilityPenalty: number;
  };
  reasons: string[];
};

const FALLBACK_PHASE_SPLIT = { auto: 0.22, teleop: 0.63, endgame: 0.15 } as const;
const climbField = allMatchFields.find((f) => f.key === "endgameClimb");

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

function mean(values: readonly number[]): number {
  return values.reduce((s, v) => s + v, 0) / values.length;
}

function summarize(values: readonly number[]): SummaryStats | null {
  const n = values.length;
  if (n === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const avgVal = mean(sorted);
  const medianVal =
    n % 2 === 1
      ? sorted[(n - 1) / 2]
      : (sorted[n / 2 - 1] + sorted[n / 2]) / 2;
  let sdVal: number | null = null;
  if (n >= 2) {
    const variance =
      sorted.reduce((s, v) => s + (v - avgVal) ** 2, 0) / (n - 1);
    sdVal = round2(Math.sqrt(variance));
  }
  return {
    avg: round2(avgVal),
    median: round2(medianVal),
    min: round2(sorted[0]),
    max: round2(sorted[n - 1]),
    sd: sdVal,
  };
}

export function computeTeamStats(
  reports: readonly AnalyticsReportInput[],
): TeamStats {
  const submitted = reports.filter((r) => r.status === "submitted");
  if (submitted.length === 0) {
    return {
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
  }

  const byMatch = new Map<string, AnalyticsReportInput[]>();
  for (const r of submitted) {
    const list = byMatch.get(r.matchKey) ?? [];
    list.push(r);
    byMatch.set(r.matchKey, list);
  }

  const matchHistory: MatchHistoryPoint[] = [];
  const fieldSums = new Map<string, number>();
  const fieldCounts = new Map<string, number>();
  const tagCounts: Record<string, number> = {};
  const defenseRatings: number[] = [];
  let climbSum = 0;
  let defenseMatches = 0;

  for (const [matchKey, group] of byMatch) {
    const primaries = group.filter((r) => r.claimRole === "primary");
    let chosen: AnalyticsReportInput[];
    let claimRole: "primary" | "secondary";
    if (primaries.length > 0) {
      let latest = primaries[0];
      for (let i = 1; i < primaries.length; i++) {
        if (primaries[i].updatedAt >= latest.updatedAt) latest = primaries[i];
      }
      chosen = [latest];
      claimRole = "primary";
    } else {
      chosen = group;
      claimRole = "secondary";
    }

    const ptsList = chosen.map((r) => computeMatchPoints(r.metrics));
    const autoPts = mean(ptsList.map((p) => p.auto));
    const teleopPts = mean(ptsList.map((p) => p.teleop));
    const endgamePts = mean(ptsList.map((p) => p.endgame));
    const totalPts = mean(ptsList.map((p) => p.total));
    const driverRating = mean(chosen.map((r) => r.driverRating));

    const defInMatch = chosen.filter(
      (r) => r.playedDefense && r.defenseRating !== undefined,
    );
    const defRating =
      defInMatch.length > 0
        ? mean(defInMatch.map((r) => r.defenseRating!))
        : null;
    const playedDefense = chosen.some((r) => r.playedDefense);
    if (playedDefense) defenseMatches += 1;
    if (defRating !== null) defenseRatings.push(defRating);

    if (climbField) {
      const climbFrac = mean(
        chosen.map((r) =>
          computeFieldPoints(climbField, r.metrics.endgameClimb) > 0 ? 1 : 0,
        ),
      );
      climbSum += climbFrac;
    }

    // Dedup tags per match so secondary co-scouts never double-count breakdowns.
    const matchTags = new Set<string>();
    for (const r of chosen) {
      for (const tag of r.tags) matchTags.add(tag);
    }
    for (const tag of matchTags) {
      tagCounts[tag] = (tagCounts[tag] ?? 0) + 1;
    }

    for (const field of allMatchFields) {
      if (field.type === "counter") {
        const vals = chosen
          .map((r) => r.metrics[field.key])
          .filter((v): v is number => typeof v === "number" && Number.isFinite(v));
        if (vals.length > 0) {
          fieldSums.set(field.key, (fieldSums.get(field.key) ?? 0) + mean(vals));
          fieldCounts.set(field.key, (fieldCounts.get(field.key) ?? 0) + 1);
        }
      } else if (field.type === "boolean") {
        const vals = chosen
          .map((r) => r.metrics[field.key])
          .filter((v): v is boolean => typeof v === "boolean");
        if (vals.length > 0) {
          const frac = mean(vals.map((v) => (v ? 1 : 0)));
          fieldSums.set(field.key, (fieldSums.get(field.key) ?? 0) + frac);
          fieldCounts.set(field.key, (fieldCounts.get(field.key) ?? 0) + 1);
        }
      }
    }

    const head = chosen[0];
    matchHistory.push({
      matchKey,
      compLevel: head.compLevel,
      matchNumber: head.matchNumber,
      sortOrder: head.sortOrder,
      alliance: head.alliance,
      autoPts: round2(autoPts),
      teleopPts: round2(teleopPts),
      endgamePts: round2(endgamePts),
      totalPts: round2(totalPts),
      driverRating: round2(driverRating),
      defenseRating: defRating !== null ? round2(defRating) : null,
      playedDefense,
      claimRole,
      sourceCount: chosen.length,
    });
  }

  matchHistory.sort((a, b) => a.sortOrder - b.sortOrder);

  const fieldAvgs: Record<string, number> = {};
  for (const [key, sum] of fieldSums) {
    const count = fieldCounts.get(key) ?? 0;
    if (count > 0) fieldAvgs[key] = round2(sum / count);
  }

  const n = matchHistory.length;
  return {
    scoutedMatchCount: n,
    rawReportCount: submitted.length,
    totalPts: summarize(matchHistory.map((m) => m.totalPts)),
    autoPts: summarize(matchHistory.map((m) => m.autoPts)),
    teleopPts: summarize(matchHistory.map((m) => m.teleopPts)),
    endgamePts: summarize(matchHistory.map((m) => m.endgamePts)),
    fieldAvgs,
    climbSuccessRate: climbField ? round2(climbSum / n) : null,
    avgDriverRating: round2(mean(matchHistory.map((m) => m.driverRating))),
    avgDefenseRating:
      defenseRatings.length > 0 ? round2(mean(defenseRatings)) : null,
    defensePlayRate: round2(defenseMatches / n),
    tagCounts,
    matchHistory,
  };
}

function blendRobot(
  team: TeamPredictionInput,
  priorK: number,
  eventAvg: { auto: number; teleop: number; endgame: number; total: number },
): RobotProjection {
  const n = team.stats.scoutedMatchCount;
  const hasScout =
    n > 0 &&
    team.stats.totalPts !== null &&
    team.stats.autoPts !== null &&
    team.stats.teleopPts !== null &&
    team.stats.endgamePts !== null;
  const hasPhaseEpa =
    team.epaAuto != null &&
    team.epaTeleop != null &&
    team.epaEndgame != null;
  const hasTotalEpa = team.epaTotal != null;

  let auto: number;
  let teleop: number;
  let endgame: number;
  let total: number;
  let scoutWeight = 0;
  let epaWeight = 0;
  let source: RobotProjection["source"];

  if (hasScout && hasPhaseEpa) {
    scoutWeight = n / (n + priorK);
    epaWeight = 1 - scoutWeight;
    auto = scoutWeight * team.stats.autoPts!.avg + epaWeight * team.epaAuto!;
    teleop =
      scoutWeight * team.stats.teleopPts!.avg + epaWeight * team.epaTeleop!;
    endgame =
      scoutWeight * team.stats.endgamePts!.avg + epaWeight * team.epaEndgame!;
    total = auto + teleop + endgame;
    source = "hybrid";
  } else if (hasScout && hasTotalEpa) {
    scoutWeight = n / (n + priorK);
    epaWeight = 1 - scoutWeight;
    const scoutTotal = team.stats.totalPts!.avg;
    total = scoutWeight * scoutTotal + epaWeight * team.epaTotal!;
    const ratios =
      scoutTotal > 0
        ? {
            auto: team.stats.autoPts!.avg / scoutTotal,
            teleop: team.stats.teleopPts!.avg / scoutTotal,
            endgame: team.stats.endgamePts!.avg / scoutTotal,
          }
        : FALLBACK_PHASE_SPLIT;
    auto = total * ratios.auto;
    teleop = total * ratios.teleop;
    endgame = total * ratios.endgame;
    source = "hybrid";
  } else if (hasScout) {
    scoutWeight = 1;
    epaWeight = 0;
    auto = team.stats.autoPts!.avg;
    teleop = team.stats.teleopPts!.avg;
    endgame = team.stats.endgamePts!.avg;
    total = auto + teleop + endgame;
    source = "scout";
  } else if (hasPhaseEpa) {
    scoutWeight = 0;
    epaWeight = 1;
    auto = team.epaAuto!;
    teleop = team.epaTeleop!;
    endgame = team.epaEndgame!;
    total = auto + teleop + endgame;
    source = "epa";
  } else if (hasTotalEpa) {
    scoutWeight = 0;
    epaWeight = 1;
    total = team.epaTotal!;
    auto = total * FALLBACK_PHASE_SPLIT.auto;
    teleop = total * FALLBACK_PHASE_SPLIT.teleop;
    endgame = total * FALLBACK_PHASE_SPLIT.endgame;
    source = "epa";
  } else {
    auto = eventAvg.auto;
    teleop = eventAvg.teleop;
    endgame = eventAvg.endgame;
    total = eventAvg.total;
    source = "none";
  }

  const priorSd = Math.max(8, 0.25 * total);
  const obsSd = team.stats.totalPts?.sd ?? null;
  const sd =
    n >= 3 && obsSd !== null ? scoutWeight * obsSd + epaWeight * priorSd : priorSd;

  return {
    teamNumber: team.teamNumber,
    nickname: team.nickname,
    auto: round2(auto),
    teleop: round2(teleop),
    endgame: round2(endgame),
    total: round2(total),
    sd: round2(sd),
    scoutWeight: round2(scoutWeight),
    epaWeight: round2(epaWeight),
    source,
  };
}

export function predictMatch(input: PredictMatchInput): MatchPrediction {
  const priorK = Math.max(0, input.priorK ?? 3);
  const fallback = input.eventAvgRobot ?? {
    auto: 0,
    teleop: 0,
    endgame: 0,
    total: 0,
  };

  const redRobots = input.red.map((t) => blendRobot(t, priorK, fallback));
  const blueRobots = input.blue.map((t) => blendRobot(t, priorK, fallback));

  const sumAlliance = (robots: RobotProjection[]): AllianceProjection => ({
    auto: round2(robots.reduce((s, r) => s + r.auto, 0)),
    teleop: round2(robots.reduce((s, r) => s + r.teleop, 0)),
    endgame: round2(robots.reduce((s, r) => s + r.endgame, 0)),
    total: round2(robots.reduce((s, r) => s + r.total, 0)),
    robots,
  });

  const red = sumAlliance(redRobots);
  const blue = sumAlliance(blueRobots);
  const delta = round2(red.total - blue.total);
  const varSum =
    redRobots.reduce((s, r) => s + r.sd ** 2, 0) +
    blueRobots.reduce((s, r) => s + r.sd ** 2, 0);
  const sigmaDiff = round2(Math.max(10, Math.sqrt(varSum)));

  const redWinProb =
    delta === 0
      ? 0.5
      : clamp(1 / (1 + Math.exp((-1.702 * delta) / sigmaDiff)), 0.01, 0.99);

  return {
    red,
    blue,
    delta,
    sigmaDiff,
    redWinProb,
    blueWinProb: 1 - redWinProb,
    priorK,
  };
}

function minMaxNorm(values: readonly number[]): (v: number) => number {
  if (values.length === 0) return () => 0.5;
  const min = Math.min(...values);
  const max = Math.max(...values);
  if (max === min) return () => 0.5;
  return (v) => clamp((v - min) / (max - min), 0, 1);
}

export function rankPartnersForCaptain(
  input: RankPartnersInput,
): RankedPartner[] {
  const {
    teams,
    captainTeamNumber = TEAM_NUMBER,
    excludedTeamNumbers = [],
    hideDnp = false,
    priorK = 3,
  } = input;
  const weights: PartnerWeights = {
    ...DEFAULT_PARTNER_WEIGHTS,
    ...input.weights,
  };

  if (teams.length === 0) return [];

  const zeroAvg = { auto: 0, teleop: 0, endgame: 0, total: 0 };
  const blendedList = teams.map((t) => ({
    team: t,
    proj: blendRobot(t, Math.max(0, priorK), zeroAvg),
  }));

  const normAuto = minMaxNorm(blendedList.map((x) => x.proj.auto));
  const normTeleop = minMaxNorm(blendedList.map((x) => x.proj.teleop));
  const normEndgame = minMaxNorm(blendedList.map((x) => x.proj.endgame));

  const zByTeam = new Map<
    number,
    { auto: number; teleop: number; endgame: number }
  >();
  for (const { team, proj } of blendedList) {
    zByTeam.set(team.teamNumber, {
      auto: normAuto(proj.auto),
      teleop: normTeleop(proj.teleop),
      endgame: normEndgame(proj.endgame),
    });
  }

  const captainZ = zByTeam.get(captainTeamNumber);
  const rawGaps = captainZ
    ? {
        auto: Math.max(0, 1 - captainZ.auto),
        teleop: Math.max(0, 1 - captainZ.teleop),
        endgame: Math.max(0, 1 - captainZ.endgame),
      }
    : { auto: 1, teleop: 1, endgame: 1 };
  const gapSum = rawGaps.auto + rawGaps.teleop + rawGaps.endgame;
  const gaps =
    gapSum > 0
      ? {
          auto: rawGaps.auto / gapSum,
          teleop: rawGaps.teleop / gapSum,
          endgame: rawGaps.endgame / gapSum,
        }
      : { auto: 1 / 3, teleop: 1 / 3, endgame: 1 / 3 };

  const wSum =
    weights.auto +
    weights.teleop +
    weights.endgame +
    weights.consistency +
    weights.defense +
    weights.synergy;

  const excluded = new Set(excludedTeamNumbers);
  const ranked: RankedPartner[] = [];

  for (const { team, proj } of blendedList) {
    if (team.teamNumber === captainTeamNumber) continue;
    if (excluded.has(team.teamNumber)) continue;
    const tierNorm = team.tier?.toLowerCase() ?? null;
    if (hideDnp && tierNorm === "dnp") continue;

    const zPhase = zByTeam.get(team.teamNumber)!;
    const n = team.stats.scoutedMatchCount;
    const driverNorm = clamp((team.stats.avgDriverRating ?? 5) / 10, 0, 1);

    let zConsistency = 0.5;
    if (n >= 2 && team.stats.totalPts && team.stats.totalPts.sd !== null) {
      const cv = Math.min(
        1,
        team.stats.totalPts.sd / Math.max(1, team.stats.totalPts.avg),
      );
      zConsistency = 0.5 * driverNorm + 0.5 * (1 - cv);
    } else if (n === 1) {
      zConsistency = driverNorm;
    }

    const zDefense =
      team.stats.avgDefenseRating !== null
        ? clamp(team.stats.avgDefenseRating / 10, 0, 1)
        : 0;

    const zSynergy =
      gaps.auto * zPhase.auto +
      gaps.teleop * zPhase.teleop +
      gaps.endgame * zPhase.endgame;

    const bdCount = team.stats.tagCounts["broke_down"] ?? 0;
    const rBd = bdCount / Math.max(1, n);
    const reliabilityPenalty = 0.1 * rBd;

    const baseScore =
      wSum > 0
        ? (weights.auto * zPhase.auto +
            weights.teleop * zPhase.teleop +
            weights.endgame * zPhase.endgame +
            weights.consistency * zConsistency +
            weights.defense * zDefense +
            weights.synergy * zSynergy) /
          wSum
        : 0;

    const score = round2(100 * Math.max(0, baseScore - reliabilityPenalty));

    const reasons: string[] = [];
    const phaseEntries: { label: string; gap: number; z: number }[] = [
      { label: "auto", gap: gaps.auto, z: zPhase.auto },
      { label: "teleop", gap: gaps.teleop, z: zPhase.teleop },
      { label: "endgame", gap: gaps.endgame, z: zPhase.endgame },
    ];
    const bestComplement = phaseEntries
      .map((p) => ({ ...p, contribution: p.gap * p.z }))
      .sort((a, b) => b.contribution - a.contribution)[0];
    if (bestComplement && bestComplement.z >= 0.6) {
      reasons.push(`Complements ${bestComplement.label}`);
    }
    if (team.stats.climbSuccessRate !== null && team.stats.climbSuccessRate >= 0.7) {
      reasons.push("Reliable climb");
    }
    if (zConsistency >= 0.75 && n >= 2) {
      reasons.push("Consistent");
    }
    if (zDefense >= 0.7) {
      reasons.push("Defense option");
    }
    if (bdCount > 0) {
      reasons.push(`Breakdown risk (-${round2(reliabilityPenalty * 100)} pts)`);
    }

    ranked.push({
      teamNumber: team.teamNumber,
      nickname: team.nickname,
      tier: team.tier ?? null,
      score,
      blended: {
        auto: proj.auto,
        teleop: proj.teleop,
        endgame: proj.endgame,
        total: proj.total,
      },
      breakdown: {
        auto: round2(zPhase.auto),
        teleop: round2(zPhase.teleop),
        endgame: round2(zPhase.endgame),
        consistency: round2(zConsistency),
        defense: round2(zDefense),
        synergy: round2(zSynergy),
        reliabilityPenalty: round2(reliabilityPenalty),
      },
      reasons,
    });
  }

  return ranked.sort(
    (a, b) => b.score - a.score || a.teamNumber - b.teamNumber,
  );
}
