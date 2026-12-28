import { internalMutation } from "./_generated/server";
import { computeMatchSortOrder, type CompLevel } from "./gameConfig";

// Wipe scouting operational rows (local dev only):
//   bunx convex run dev:clearReports
export const clearReports = internalMutation({
  args: {},
  handler: async (ctx) => {
    let n = 0;
    for (const table of [
      "matchReports",
      "pitReports",
      "superNotes",
      "allianceState",
    ] as const) {
      while (true) {
        const batch = await ctx.db.query(table).take(100);
        if (batch.length === 0) break;
        for (const row of batch) {
          await ctx.db.delete(row._id);
          n++;
        }
      }
    }
    return `deleted ${n} rows`;
  },
});

const SEED_TEAMS = [
  { num: 5515, nick: "Blue Power Robotics", city: "Shanghai", state: "SH", country: "China", rank: 2, w: 6, l: 1, t: 0, rs: 2.86, epa: [15.4, 46.2, 6.8], profile: { autoL: true, aP: 2, aS: 1, tP: 9, tS: 4, miss: 1, climb: "low", drv: 9, def: false, tags: ["high_cycle", "accurate", "good_driver"] } },
  { num: 254, nick: "The Cheesy Poofs", city: "San Jose", state: "CA", country: "USA", rank: 1, w: 7, l: 0, t: 0, rs: 3.14, epa: [17.8, 48.0, 10.6], profile: { autoL: true, aP: 2, aS: 2, tP: 10, tS: 3, miss: 1, climb: "high", drv: 10, def: false, tags: ["high_cycle", "fast", "reliable_climb"] } },
  { num: 1678, nick: "Citrus Circuits", city: "Davis", state: "CA", country: "USA", rank: 3, w: 6, l: 1, t: 0, rs: 2.71, epa: [16.2, 43.5, 9.8], profile: { autoL: true, aP: 2, aS: 1, tP: 8, tS: 5, miss: 1, climb: "high", drv: 9, def: false, tags: ["accurate", "reliable_climb", "good_hp"] } },
  { num: 2910, nick: "Jack in the Bot", city: "Mill Creek", state: "WA", country: "USA", rank: 4, w: 5, l: 2, t: 0, rs: 2.43, epa: [14.1, 41.2, 11.2], profile: { autoL: true, aP: 1, aS: 2, tP: 8, tS: 4, miss: 2, climb: "high", drv: 9, def: false, tags: ["fast", "reliable_climb"] } },
  { num: 4414, nick: "HighTide", city: "Ventura", state: "CA", country: "USA", rank: 5, w: 5, l: 2, t: 0, rs: 2.29, epa: [13.5, 39.8, 8.2], profile: { autoL: true, aP: 2, aS: 0, tP: 7, tS: 5, miss: 2, climb: "low", drv: 8, def: false, tags: ["high_cycle", "fast"] } },
  { num: 6328, nick: "Mechanical Advantage", city: "Littleton", state: "MA", country: "USA", rank: 6, w: 4, l: 3, t: 0, rs: 2.14, epa: [14.8, 36.4, 9.4], profile: { autoL: true, aP: 2, aS: 1, tP: 6, tS: 6, miss: 1, climb: "high", drv: 8, def: true, defR: 8, tags: ["accurate", "strong_defense"] } },
  { num: 1323, nick: "MadTown Robotics", city: "Madera", state: "CA", country: "USA", rank: 7, w: 4, l: 3, t: 0, rs: 2.0, epa: [13.0, 38.0, 7.6], profile: { autoL: true, aP: 1, aS: 1, tP: 7, tS: 4, miss: 2, climb: "low", drv: 8, def: false, tags: ["fast", "good_driver"] } },
  { num: 148, nick: "Robowranglers", city: "Greenville", state: "TX", country: "USA", rank: 8, w: 3, l: 4, t: 0, rs: 1.86, epa: [11.6, 33.2, 6.0], profile: { autoL: true, aP: 1, aS: 1, tP: 6, tS: 4, miss: 2, climb: "park", drv: 7, def: true, defR: 7, tags: ["strong_defense"] } },
  { num: 118, nick: "Robonauts", city: "Houston", state: "TX", country: "USA", rank: 9, w: 3, l: 4, t: 0, rs: 1.71, epa: [10.4, 30.8, 5.2], profile: { autoL: true, aP: 1, aS: 0, tP: 5, tS: 5, miss: 3, climb: "low", drv: 7, def: false, tags: ["good_hp", "inconsistent"] } },
  { num: 2056, nick: "OP Robotics", city: "Stoney Creek", state: "ON", country: "Canada", rank: 10, w: 2, l: 5, t: 0, rs: 1.43, epa: [12.0, 29.0, 8.8], profile: { autoL: true, aP: 1, aS: 1, tP: 5, tS: 3, miss: 2, climb: "high", drv: 7, def: true, defR: 8, tags: ["reliable_climb", "strong_defense"] } },
  { num: 3310, nick: "Black Hawk Robotics", city: "Heath", state: "TX", country: "USA", rank: 11, w: 1, l: 6, t: 0, rs: 1.14, epa: [8.5, 24.0, 3.0], profile: { autoL: false, aP: 1, aS: 0, tP: 4, tS: 4, miss: 4, climb: "park", drv: 5, def: true, defR: 6, tags: ["inconsistent", "tippy"] } },
  { num: 604, nick: "Quixilver", city: "San Jose", state: "CA", country: "USA", rank: 12, w: 1, l: 6, t: 0, rs: 0.86, epa: [7.2, 20.5, 2.4], profile: { autoL: false, aP: 0, aS: 1, tP: 3, tS: 4, miss: 4, climb: "failed", drv: 5, def: true, defR: 5, tags: ["broke_down", "tippy"] } },
] as const;

type SeedMatchSpec = {
  compLevel: CompLevel;
  setNumber: number;
  matchNumber: number;
  keySuffix: string;
  red: number[];
  blue: number[];
  redScore?: number;
  blueScore?: number;
  winner?: "red" | "blue" | "tie";
};

const SEED_MATCHES: SeedMatchSpec[] = [
  { compLevel: "pr", setNumber: 1, matchNumber: 1, keySuffix: "pr1", red: [5515, 4414, 148], blue: [254, 1323, 118] },
  { compLevel: "pr", setNumber: 1, matchNumber: 2, keySuffix: "pr2", red: [1678, 2910, 2056], blue: [6328, 3310, 604] },
  { compLevel: "qm", setNumber: 1, matchNumber: 1, keySuffix: "qm1", red: [5515, 1678, 148], blue: [254, 6328, 604], redScore: 158, blueScore: 149, winner: "red" },
  { compLevel: "qm", setNumber: 1, matchNumber: 2, keySuffix: "qm2", red: [2910, 4414, 118], blue: [1323, 2056, 3310], redScore: 142, blueScore: 118, winner: "red" },
  { compLevel: "qm", setNumber: 1, matchNumber: 3, keySuffix: "qm3", red: [254, 4414, 3310], blue: [5515, 2910, 2056], redScore: 151, blueScore: 162, winner: "blue" },
  { compLevel: "qm", setNumber: 1, matchNumber: 4, keySuffix: "qm4", red: [1678, 1323, 604], blue: [6328, 148, 118], redScore: 136, blueScore: 129, winner: "red" },
  { compLevel: "qm", setNumber: 1, matchNumber: 5, keySuffix: "qm5", red: [5515, 6328, 3310], blue: [1678, 4414, 2056], redScore: 147, blueScore: 147, winner: "tie" },
  { compLevel: "qm", setNumber: 1, matchNumber: 6, keySuffix: "qm6", red: [254, 2910, 148], blue: [1323, 118, 604], redScore: 168, blueScore: 112, winner: "red" },
  { compLevel: "qm", setNumber: 1, matchNumber: 7, keySuffix: "qm7", red: [5515, 1323, 2056], blue: [254, 1678, 3310] },
  { compLevel: "qm", setNumber: 1, matchNumber: 8, keySuffix: "qm8", red: [2910, 6328, 604], blue: [4414, 148, 118] },
  { compLevel: "sf", setNumber: 1, matchNumber: 1, keySuffix: "sf1m1", red: [5515, 2910, 6328], blue: [254, 1678, 4414] },
  { compLevel: "f", setNumber: 1, matchNumber: 1, keySuffix: "f1m1", red: [5515, 2910, 6328], blue: [254, 1678, 2056] },
];

// Local-dev seeding (no TBA key required):
//   bunx convex run dev:seed
export const seed = internalMutation({
  args: {},
  handler: async (ctx) => {
    const existing = await ctx.db
      .query("events")
      .withIndex("by_key", (q) => q.eq("key", "2027dev"))
      .first();
    if (existing !== null) return "already seeded";

    const now = Date.now();
    // Use role "scout" so the first real signed-in user still becomes admin.
    let scout = await ctx.db
      .query("users")
      .withIndex("email", (q) => q.eq("email", "seed@team5515.local"))
      .first();
    if (scout === null) {
      const scoutId = await ctx.db.insert("users", {
        email: "seed@team5515.local",
        name: "BP Seed Scout",
        role: "scout",
      });
      scout = (await ctx.db.get(scoutId))!;
    }

    const anyEvent = await ctx.db.query("events").first();
    const eventId = await ctx.db.insert("events", {
      key: "2027dev",
      name: "BPScouting 2027 Test Event",
      year: 2027,
      isActive: anyEvent === null,
      lastTbaSyncAt: now,
      lastStatboticsSyncAt: now,
    });

    const teamMap = new Map<number, (typeof SEED_TEAMS)[number]>(
      SEED_TEAMS.map((t) => [t.num, t]),
    );
    for (const t of SEED_TEAMS) {
      const [epaAuto, epaTeleop, epaEndgame] = t.epa;
      const epaTotal = Math.round((epaAuto + epaTeleop + epaEndgame) * 10) / 10;
      await ctx.db.insert("teams", {
        eventId,
        teamKey: `frc${t.num}`,
        number: t.num,
        nickname: t.nick,
        city: t.city,
        stateProv: t.state,
        country: t.country,
        tbaRank: t.rank,
        tbaWins: t.w,
        tbaLosses: t.l,
        tbaTies: t.t,
        tbaRankingScore: t.rs,
        tbaMatchesPlayed: t.w + t.l + t.t,
        epaTotal,
        epaAuto,
        epaTeleop,
        epaEndgame,
        epaUnitless: Math.round(1450 + epaTotal * 6),
        epaNorm: Math.round(1480 + epaTotal * 5),
        epaUpdatedAt: now,
      });
    }

    for (let i = 0; i < SEED_MATCHES.length; i++) {
      const m = SEED_MATCHES[i];
      await ctx.db.insert("matches", {
        eventId,
        matchKey: `2027dev_${m.keySuffix}`,
        compLevel: m.compLevel,
        setNumber: m.setNumber,
        matchNumber: m.matchNumber,
        sortOrder: computeMatchSortOrder(m.compLevel, m.setNumber, m.matchNumber),
        redTeams: m.red,
        blueTeams: m.blue,
        scheduledTime: now + (i - 5) * 8 * 60 * 1000,
        redScore: m.redScore,
        blueScore: m.blueScore,
        winningAlliance: m.winner,
      });
    }

    // Seed submitted primary matchReports for Q1-Q5 so analytics, predictor,
    // and partner ranker populate immediately while Q6-Q8 & playoffs stay open.
    let reportCount = 0;
    for (const m of SEED_MATCHES.filter(
      (s) => s.compLevel === "qm" && s.matchNumber <= 5,
    )) {
      const sortOrder = computeMatchSortOrder(
        m.compLevel,
        m.setNumber,
        m.matchNumber,
      );
      const matchKey = `2027dev_${m.keySuffix}`;
      const entries: { teamNumber: number; alliance: "red" | "blue" }[] = [
        ...m.red.map((teamNumber) => ({ teamNumber, alliance: "red" as const })),
        ...m.blue.map((teamNumber) => ({
          teamNumber,
          alliance: "blue" as const,
        })),
      ];
      for (const { teamNumber, alliance } of entries) {
        const spec = teamMap.get(teamNumber)!;
        const p = spec.profile;
        const jitter = ((m.matchNumber + teamNumber) % 3) - 1;
        await ctx.db.insert("matchReports", {
          eventId,
          matchKey,
          compLevel: m.compLevel,
          matchNumber: m.matchNumber,
          sortOrder,
          teamNumber,
          alliance,
          scoutId: scout._id,
          claimRole: "primary",
          status: "submitted",
          metrics: {
            autoLeave: p.autoL,
            autoPrimary: Math.max(0, p.aP + (jitter > 0 ? 1 : 0)),
            autoSecondary: p.aS,
            teleopPrimary: Math.max(0, p.tP + jitter),
            teleopSecondary: Math.max(0, p.tS + (jitter < 0 ? 1 : 0)),
            teleopMisses: Math.max(0, p.miss + (jitter === 0 ? 0 : 1)),
            endgameClimb: p.climb,
          },
          playedDefense: p.def,
          driverRating: p.drv,
          defenseRating: "defR" in p ? p.defR : undefined,
          tags: [...p.tags],
          autoNotes:
            teamNumber === 5515
              ? "Clean center auto route, no interference."
              : "Consistent starting routine.",
          teleopNotes:
            teamNumber === 604 && m.matchNumber === 1
              ? "Lost comms for ~30s mid-match."
              : "Smooth cycles across neutral zone.",
          updatedAt: now - (6 - m.matchNumber) * 600_000,
        });
        reportCount += 1;
      }
    }

    // Secondary training reports on Q1 to exercise primary/secondary dedup.
    await ctx.db.insert("matchReports", {
      eventId,
      matchKey: "2027dev_qm1",
      compLevel: "qm",
      matchNumber: 1,
      sortOrder: computeMatchSortOrder("qm", 1, 1),
      teamNumber: 5515,
      alliance: "red",
      scoutId: scout._id,
      claimRole: "secondary",
      status: "submitted",
      metrics: {
        autoLeave: true,
        autoPrimary: 1,
        autoSecondary: 1,
        teleopPrimary: 7,
        teleopSecondary: 3,
        teleopMisses: 2,
        endgameClimb: "park",
      },
      playedDefense: false,
      driverRating: 8,
      tags: ["accurate"],
      autoNotes: "Training scout check.",
      teleopNotes: "Missed one cycle count while watching climb.",
      updatedAt: now - 300_000,
    });
    reportCount += 1;

    // Seed pit reports for 10 of 12 teams (leave 3310 & 604 pending).
    for (const t of SEED_TEAMS.slice(0, 10)) {
      const highTier = t.rank <= 4;
      await ctx.db.insert("pitReports", {
        eventId,
        teamNumber: t.num,
        scoutId: scout._id,
        answers: {
          drivetrain: t.num === 148 ? "tank" : "swerve",
          intakeType: "both",
          scoringCapability: "both",
          maxClimb:
            t.profile.climb === "high" || t.profile.climb === "low"
              ? t.profile.climb
              : "park",
          gamePieceCapacity: highTier ? 3 : 2,
          autoRoutesCount: highTier ? 4 : 2,
          hasVision: true,
          weightLbs: 112 + (t.num % 12),
        },
        notes:
          t.num === 5515
            ? "Blue Power Robotics flagship swerve; fast cycle intake, upgrading high climb winch."
            : `Clean wiring and ${highTier ? "multi-route auto" : "reliable base auto"}.`,
        updatedAt: now - 3_600_000,
      });
    }

    const seedSuperNotes = [
      {
        matchKey: "2027dev_qm1",
        alliance: "red" as const,
        focusTeams: [5515, 1678],
        notes: "5515 and 1678 staggered cycles cleanly with zero collisions.",
      },
      {
        matchKey: "2027dev_qm3",
        alliance: "blue" as const,
        focusTeams: [5515, 2910],
        notes: "2910's high climb paired nicely with 5515's teleop pace.",
      },
      {
        matchKey: "2027dev_qm5",
        alliance: "red" as const,
        focusTeams: [6328, 5515],
        notes: "6328 absorbed heavy defense so 5515 kept scoring unobstructed.",
      },
    ];
    for (const sn of seedSuperNotes) {
      await ctx.db.insert("superNotes", {
        eventId,
        ...sn,
        authorId: scout._id,
        updatedAt: now - 900_000,
      });
    }

    await ctx.db.insert("pickLists", {
      eventId,
      ownerId: scout._id,
      name: "Primary",
      isPrimary: true,
      t1: [254, 1678, 2910],
      t2: [4414, 6328, 1323],
      t3: [148, 118, 2056],
      dnp: [604],
      updatedAt: now,
    });

    return `seeded event 2027dev with ${SEED_TEAMS.length} teams, ${SEED_MATCHES.length} matches, ${reportCount} reports`;
  },
});
