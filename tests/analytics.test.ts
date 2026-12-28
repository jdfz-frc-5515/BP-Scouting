import { describe, expect, test } from "bun:test";
import {
  SEASON_YEAR,
  TEAM_NUMBER,
  allMatchFields,
  computeMatchPoints,
  computeMatchSortOrder,
  defaultMatchMetrics,
  defaultPitAnswers,
  formatMatchLabel,
  pitFields,
  tags,
  type MetricValue,
} from "../convex/gameConfig";
import {
  computeTeamStats,
  predictMatch,
  rankPartnersForCaptain,
  type AnalyticsReportInput,
  type TeamPredictionInput,
} from "../convex/lib/analytics";

function makeReport(
  overrides: Partial<AnalyticsReportInput> & { metrics?: Record<string, MetricValue> },
): AnalyticsReportInput {
  return {
    matchKey: "2027dev_qm1",
    compLevel: "qm",
    matchNumber: 1,
    sortOrder: computeMatchSortOrder("qm", 1, 1),
    alliance: "red",
    claimRole: "primary",
    status: "submitted",
    metrics: defaultMatchMetrics(),
    playedDefense: false,
    driverRating: 7,
    tags: [],
    updatedAt: 1000,
    ...overrides,
  };
}

function makeTeamPred(
  teamNumber: number,
  reports: AnalyticsReportInput[],
  epa?: { total?: number; auto?: number; teleop?: number; endgame?: number },
): TeamPredictionInput {
  return {
    teamNumber,
    nickname: `Team ${teamNumber}`,
    stats: computeTeamStats(reports),
    epaTotal: epa?.total,
    epaAuto: epa?.auto,
    epaTeleop: epa?.teleop,
    epaEndgame: epa?.endgame,
  };
}

describe("gameConfig", () => {
  test("exports 5515 2027 metadata and ASCII non-reserved keys", () => {
    expect(TEAM_NUMBER).toBe(5515);
    expect(SEASON_YEAR).toBe(2027);
    const keys = [
      ...allMatchFields.map((f) => f.key),
      ...pitFields.map((f) => f.key),
      ...tags.map((t) => t.key),
    ];
    for (const key of keys) {
      expect(key.length).toBeGreaterThan(0);
      expect(/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/.test(key)).toBe(true);
    }
  });

  test("defaults and computeMatchPoints produce exact phase totals", () => {
    const defaults = defaultMatchMetrics();
    expect(computeMatchPoints(defaults)).toEqual({
      auto: 0,
      teleop: 0,
      endgame: 0,
      total: 0,
    });
    expect(defaultPitAnswers().drivetrain).toBe("swerve");

    const pts = computeMatchPoints({
      autoLeave: true, // 3
      autoPrimary: 2, // 12
      autoSecondary: 1, // 4
      teleopPrimary: 5, // 20
      teleopSecondary: 3, // 6
      teleopMisses: 4, // 0
      endgameClimb: "high", // 12
    });
    expect(pts).toEqual({ auto: 19, teleop: 26, endgame: 12, total: 57 });
  });

  test("formatMatchLabel and computeMatchSortOrder order levels properly", () => {
    expect(formatMatchLabel("pr", 1, 2)).toBe("P2");
    expect(formatMatchLabel("qm", 1, 12)).toBe("Q12");
    expect(formatMatchLabel("ef", 2, 1)).toBe("EF2-1");
    expect(formatMatchLabel("qf", 3, 2)).toBe("QF3-2");
    expect(formatMatchLabel("sf", 1, 1)).toBe("SF1-1");
    expect(formatMatchLabel("f", 1, 2)).toBe("F2");
    expect(formatMatchLabel("f", 2, 1)).toBe("F2-1");

    const orders = [
      computeMatchSortOrder("pr", 1, 1),
      computeMatchSortOrder("qm", 1, 1),
      computeMatchSortOrder("ef", 1, 1),
      computeMatchSortOrder("qf", 1, 1),
      computeMatchSortOrder("sf", 1, 1),
      computeMatchSortOrder("f", 1, 1),
    ];
    for (let i = 1; i < orders.length; i++) {
      expect(orders[i]).toBeGreaterThan(orders[i - 1]);
    }
  });
});

describe("computeTeamStats", () => {
  test("returns nulls for empty or claimed-only reports", () => {
    expect(computeTeamStats([])).toMatchObject({
      scoutedMatchCount: 0,
      rawReportCount: 0,
      totalPts: null,
      autoPts: null,
      teleopPts: null,
      endgamePts: null,
      climbSuccessRate: null,
      avgDriverRating: null,
      avgDefenseRating: null,
      defensePlayRate: null,
    });
    expect(
      computeTeamStats([makeReport({ status: "claimed" })]).scoutedMatchCount,
    ).toBe(0);
  });

  test("dedups primary over secondary and picks latest primary", () => {
    const stats = computeTeamStats([
      makeReport({
        matchKey: "m1",
        claimRole: "primary",
        updatedAt: 100,
        metrics: { ...defaultMatchMetrics(), teleopPrimary: 1 },
        tags: ["tippy"],
      }),
      makeReport({
        matchKey: "m1",
        claimRole: "primary",
        updatedAt: 200,
        metrics: { ...defaultMatchMetrics(), teleopPrimary: 5, endgameClimb: "high" },
        driverRating: 9,
        tags: ["accurate"],
      }),
      makeReport({
        matchKey: "m1",
        claimRole: "secondary",
        updatedAt: 300,
        metrics: { ...defaultMatchMetrics(), teleopPrimary: 20 },
        driverRating: 1,
        tags: ["broke_down"],
      }),
    ]);

    expect(stats.rawReportCount).toBe(3);
    expect(stats.scoutedMatchCount).toBe(1);
    expect(stats.totalPts?.avg).toBe(32); // 5*4 + 12
    expect(stats.totalPts?.sd).toBeNull();
    expect(stats.avgDriverRating).toBe(9);
    expect(stats.climbSuccessRate).toBe(1);
    expect(stats.tagCounts).toEqual({ accurate: 1 });
  });

  test("averages secondary-only reports and deduplicates tags per match", () => {
    const stats = computeTeamStats([
      makeReport({
        matchKey: "m1",
        claimRole: "secondary",
        metrics: { ...defaultMatchMetrics(), teleopPrimary: 2, endgameClimb: "low" }, // 8 + 6 = 14
        driverRating: 6,
        playedDefense: true,
        defenseRating: 8,
        tags: ["broke_down", "fast"],
      }),
      makeReport({
        matchKey: "m1",
        claimRole: "secondary",
        metrics: { ...defaultMatchMetrics(), teleopPrimary: 4, endgameClimb: "none" }, // 16
        driverRating: 8,
        playedDefense: false,
        tags: ["broke_down"],
      }),
    ]);

    expect(stats.scoutedMatchCount).toBe(1);
    expect(stats.rawReportCount).toBe(2);
    expect(stats.totalPts?.avg).toBe(15);
    expect(stats.fieldAvgs.teleopPrimary).toBe(3);
    expect(stats.climbSuccessRate).toBe(0.5);
    expect(stats.avgDriverRating).toBe(7);
    expect(stats.avgDefenseRating).toBe(8);
    expect(stats.defensePlayRate).toBe(1);
    expect(stats.tagCounts.broke_down).toBe(1);
    expect(stats.tagCounts.fast).toBe(1);
  });

  test("computes odd/even median, min, max, sample sd, and sorted history", () => {
    const stats = computeTeamStats([
      makeReport({
        matchKey: "qm3",
        matchNumber: 3,
        sortOrder: computeMatchSortOrder("qm", 1, 3),
        metrics: { ...defaultMatchMetrics(), teleopSecondary: 10 }, // 20
      }),
      makeReport({
        matchKey: "qm1",
        matchNumber: 1,
        sortOrder: computeMatchSortOrder("qm", 1, 1),
        metrics: { ...defaultMatchMetrics(), teleopSecondary: 5 }, // 10
      }),
      makeReport({
        matchKey: "qm2",
        matchNumber: 2,
        sortOrder: computeMatchSortOrder("qm", 1, 2),
        metrics: { ...defaultMatchMetrics(), teleopSecondary: 15 }, // 30
      }),
      makeReport({
        matchKey: "pr1",
        compLevel: "pr",
        matchNumber: 1,
        sortOrder: computeMatchSortOrder("pr", 1, 1),
        metrics: { ...defaultMatchMetrics(), teleopSecondary: 20 }, // 40
      }),
    ]);

    expect(stats.matchHistory.map((m) => m.matchKey)).toEqual([
      "pr1",
      "qm1",
      "qm2",
      "qm3",
    ]);
    // Sorted values: [10, 20, 30, 40] -> avg 25, median 25, sample sd sqrt(500/3) = 12.91
    expect(stats.totalPts).toEqual({
      avg: 25,
      median: 25,
      min: 10,
      max: 40,
      sd: 12.91,
    });

    const oddStats = computeTeamStats([
      makeReport({
        matchKey: "m1",
        metrics: { ...defaultMatchMetrics(), teleopSecondary: 5 }, // 10
      }),
      makeReport({
        matchKey: "m2",
        metrics: { ...defaultMatchMetrics(), teleopSecondary: 20 }, // 40
      }),
      makeReport({
        matchKey: "m3",
        metrics: { ...defaultMatchMetrics(), teleopSecondary: 6 }, // 12
      }),
    ]);
    expect(oddStats.totalPts?.median).toBe(12);
  });
});

describe("predictMatch", () => {
  test("blends scout and phase EPA with shrinkage k=3 and blends SD when n>=3", () => {
    // 3 matches with total=60 (auto 12, teleop 36, endgame 12) and varied totals for SD.
    const reports = [
      makeReport({
        matchKey: "m1",
        metrics: { ...defaultMatchMetrics(), autoPrimary: 2, teleopPrimary: 6, endgameClimb: "high" }, // 12+24+12=48
      }),
      makeReport({
        matchKey: "m2",
        metrics: { ...defaultMatchMetrics(), autoPrimary: 2, teleopPrimary: 9, endgameClimb: "high" }, // 12+36+12=60
      }),
      makeReport({
        matchKey: "m3",
        metrics: { ...defaultMatchMetrics(), autoPrimary: 2, teleopPrimary: 12, endgameClimb: "high" }, // 12+48+12=72
      }),
    ];
    // obs sd = 12, priorSd = max(8, 0.25 * 50) = 12.5, blended sd = 0.5*12 + 0.5*12.5 = 12.25
    const redRobot = makeTeamPred(5515, reports, { auto: 8, teleop: 24, endgame: 8 }); // total 40
    const blueRobot = makeTeamPred(254, [], { auto: 8, teleop: 24, endgame: 8 }); // EPA only = 40

    const pred = predictMatch({ red: [redRobot], blue: [blueRobot], priorK: 3 });
    expect(pred.red.robots[0]).toMatchObject({
      auto: 10,
      teleop: 30,
      endgame: 10,
      total: 50,
      sd: 12.25,
      scoutWeight: 0.5,
      epaWeight: 0.5,
      source: "hybrid",
    });
    expect(pred.blue.robots[0]).toMatchObject({
      auto: 8,
      teleop: 24,
      endgame: 8,
      total: 40,
      sd: 10,
      scoutWeight: 0,
      epaWeight: 1,
      source: "epa",
    });
    expect(pred.delta).toBe(10);
    expect(pred.redWinProb).toBeGreaterThan(0.5);
    expect(pred.redWinProb + pred.blueWinProb).toBeCloseTo(1, 10);
  });

  test("handles total-only EPA, scout-only, none fallback, exact tie, and probability clamp", () => {
    const totalOnly = makeTeamPred(1, [], { total: 100 });
    const scoutOnly = makeTeamPred(2, [
      makeReport({
        matchKey: "m1",
        metrics: { ...defaultMatchMetrics(), teleopPrimary: 10 }, // 40
      }),
    ]);
    const noneTeam = makeTeamPred(3, []);

    const pred = predictMatch({
      red: [totalOnly, scoutOnly, noneTeam],
      blue: [totalOnly, scoutOnly, noneTeam],
      eventAvgRobot: { auto: 5, teleop: 15, endgame: 5, total: 25 },
    });

    expect(pred.red.robots[0]).toMatchObject({
      auto: 22,
      teleop: 63,
      endgame: 15,
      total: 100,
      source: "epa",
    });
    expect(pred.red.robots[1].source).toBe("scout");
    expect(pred.red.robots[2]).toMatchObject({ total: 25, source: "none" });
    expect(pred.delta).toBe(0);
    expect(pred.redWinProb).toBe(0.5);
    expect(pred.blueWinProb).toBe(0.5);

    const blowout = predictMatch({
      red: [makeTeamPred(10, [], { total: 500 })],
      blue: [makeTeamPred(20, [], { total: 0 })],
    });
    expect(blowout.redWinProb).toBe(0.99);
    expect(blowout.blueWinProb).toBeCloseTo(0.01, 10);
  });
});

describe("rankPartnersForCaptain", () => {
  test("favors candidate complementing captain weak phase and penalizes breakdowns", () => {
    // Captain 5515 dominates auto & teleop but has 0 endgame.
    const captain = makeTeamPred(5515, [], { auto: 20, teleop: 50, endgame: 0 });
    // Two identical total EPA teams (60 pts): Endgame Specialist vs Auto Specialist.
    const endgameSpec = makeTeamPred(1001, [], { auto: 0, teleop: 30, endgame: 30 });
    const autoSpec = makeTeamPred(1002, [], { auto: 30, teleop: 30, endgame: 0 });
    // Identical stats to Endgame Specialist except broke down in 1 of 2 matches.
    const flaky = {
      ...makeTeamPred(
        1003,
        [
          makeReport({
            matchKey: "m1",
            metrics: { ...defaultMatchMetrics(), teleopPrimary: 7, teleopSecondary: 1, endgameClimb: "high" }, // 42
            tags: ["broke_down"],
          }),
          makeReport({
            matchKey: "m2",
            metrics: { ...defaultMatchMetrics(), teleopPrimary: 7, teleopSecondary: 1, endgameClimb: "high" },
          }),
        ],
        { auto: 0, teleop: 30, endgame: 30 },
      ),
      tier: "DNP",
    };

    const ranked = rankPartnersForCaptain({
      teams: [captain, endgameSpec, autoSpec, flaky],
      captainTeamNumber: 5515,
      weights: { auto: 0, teleop: 0, endgame: 0, consistency: 0, defense: 0, synergy: 1 },
    });

    expect(ranked.some((r) => r.teamNumber === 5515)).toBe(false);
    expect(ranked[0].teamNumber).toBe(1001);
    expect(ranked[0].breakdown.synergy).toBeGreaterThan(ranked[1].breakdown.synergy);
    const flakyEntry = ranked.find((r) => r.teamNumber === 1003)!;
    expect(flakyEntry.breakdown.reliabilityPenalty).toBe(0.05);

    const hidden = rankPartnersForCaptain({
      teams: [captain, endgameSpec, autoSpec, flaky],
      captainTeamNumber: 5515,
      hideDnp: true,
    });
    expect(hidden.some((r) => r.teamNumber === 1003)).toBe(false);
  });

  test("handles degenerate min===max and zero weights without NaN", () => {
    const t1 = makeTeamPred(5515, [], { auto: 10, teleop: 20, endgame: 5 });
    const t2 = makeTeamPred(100, [], { auto: 10, teleop: 20, endgame: 5 });
    const ranked = rankPartnersForCaptain({
      teams: [t1, t2],
      captainTeamNumber: 5515,
      weights: { auto: 0, teleop: 0, endgame: 0, consistency: 0, defense: 0, synergy: 0 },
    });
    expect(ranked).toHaveLength(1);
    expect(Number.isFinite(ranked[0].score)).toBe(true);
    expect(ranked[0].score).toBe(0);
    expect(ranked[0].breakdown.auto).toBe(0.5);
  });
});
