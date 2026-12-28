import { authTables } from "@convex-dev/auth/server";
import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const compLevel = v.union(
  v.literal("pr"),
  v.literal("qm"),
  v.literal("ef"),
  v.literal("qf"),
  v.literal("sf"),
  v.literal("f"),
);

export const allianceColor = v.union(v.literal("red"), v.literal("blue"));

export const superAlliance = v.union(
  v.literal("red"),
  v.literal("blue"),
  v.literal("overall"),
);

export const claimRole = v.union(v.literal("primary"), v.literal("secondary"));

export const allianceRound = v.union(
  v.literal("captain"),
  v.literal("pick1"),
  v.literal("pick2"),
  v.literal("backup"),
);

export const metricVal = v.union(v.number(), v.string(), v.boolean());
export const metricsRecord = v.record(v.string(), metricVal);

export const tier = v.union(
  v.literal("t1"),
  v.literal("t2"),
  v.literal("t3"),
  v.literal("dnp"),
);

export default defineSchema({
  ...authTables,

  users: defineTable({
    name: v.optional(v.string()),
    email: v.optional(v.string()),
    emailVerificationTime: v.optional(v.number()),
    image: v.optional(v.string()),
    isAnonymous: v.optional(v.boolean()),
    phone: v.optional(v.string()),
    phoneVerificationTime: v.optional(v.number()),
    // Assigned on first sign-in; first user ever becomes admin.
    role: v.optional(v.union(v.literal("admin"), v.literal("scout"))),
  })
    .index("email", ["email"])
    .index("by_role", ["role"]),

  events: defineTable({
    key: v.string(),
    name: v.string(),
    year: v.number(),
    isActive: v.boolean(),
    lastTbaSyncAt: v.optional(v.number()),
    lastStatboticsSyncAt: v.optional(v.number()),
  })
    .index("by_key", ["key"])
    .index("by_isActive", ["isActive"]),

  teams: defineTable({
    eventId: v.id("events"),
    teamKey: v.string(),
    number: v.number(),
    nickname: v.string(),
    city: v.optional(v.string()),
    stateProv: v.optional(v.string()),
    country: v.optional(v.string()),
    tbaRank: v.optional(v.number()),
    tbaWins: v.optional(v.number()),
    tbaLosses: v.optional(v.number()),
    tbaTies: v.optional(v.number()),
    tbaRankingScore: v.optional(v.number()),
    tbaMatchesPlayed: v.optional(v.number()),
    epaTotal: v.optional(v.number()),
    epaAuto: v.optional(v.number()),
    epaTeleop: v.optional(v.number()),
    epaEndgame: v.optional(v.number()),
    epaUnitless: v.optional(v.number()),
    epaNorm: v.optional(v.number()),
    epaUpdatedAt: v.optional(v.number()),
  })
    .index("by_eventId", ["eventId"])
    .index("by_eventId_and_number", ["eventId", "number"]),

  matches: defineTable({
    eventId: v.id("events"),
    matchKey: v.string(),
    compLevel,
    setNumber: v.number(),
    matchNumber: v.number(),
    sortOrder: v.number(),
    redTeams: v.array(v.number()),
    blueTeams: v.array(v.number()),
    scheduledTime: v.optional(v.number()),
    redScore: v.optional(v.number()),
    blueScore: v.optional(v.number()),
    winningAlliance: v.optional(
      v.union(v.literal("red"), v.literal("blue"), v.literal("tie")),
    ),
  })
    .index("by_eventId_and_sortOrder", ["eventId", "sortOrder"])
    .index("by_eventId_and_matchKey", ["eventId", "matchKey"])
    .index("by_eventId_and_compLevel_and_sortOrder", [
      "eventId",
      "compLevel",
      "sortOrder",
    ]),

  pitReports: defineTable({
    eventId: v.id("events"),
    teamNumber: v.number(),
    scoutId: v.id("users"),
    answers: metricsRecord,
    photoStorageId: v.optional(v.id("_storage")),
    notes: v.string(),
    updatedAt: v.number(),
  }).index("by_eventId_and_teamNumber", ["eventId", "teamNumber"]),

  matchReports: defineTable({
    eventId: v.id("events"),
    matchKey: v.string(),
    compLevel,
    matchNumber: v.number(),
    sortOrder: v.number(),
    teamNumber: v.number(),
    alliance: allianceColor,
    scoutId: v.id("users"),
    claimRole,
    status: v.union(v.literal("claimed"), v.literal("submitted")),
    metrics: metricsRecord,
    playedDefense: v.boolean(),
    driverRating: v.number(),
    defenseRating: v.optional(v.number()),
    tags: v.array(v.string()),
    autoNotes: v.string(),
    teleopNotes: v.string(),
    endgameNotes: v.optional(v.string()),
    updatedAt: v.number(),
  })
    .index("by_eventId_and_matchKey", ["eventId", "matchKey"])
    .index("by_eventId_and_matchKey_and_teamNumber", [
      "eventId",
      "matchKey",
      "teamNumber",
    ])
    .index("by_eventId_and_matchKey_and_teamNumber_and_claimRole", [
      "eventId",
      "matchKey",
      "teamNumber",
      "claimRole",
    ])
    .index("by_eventId_and_teamNumber", ["eventId", "teamNumber"])
    .index("by_scoutId", ["scoutId"]),

  superNotes: defineTable({
    eventId: v.id("events"),
    matchKey: v.string(),
    alliance: superAlliance,
    authorId: v.id("users"),
    focusTeams: v.array(v.number()),
    notes: v.string(),
    updatedAt: v.number(),
  })
    .index("by_eventId_and_matchKey", ["eventId", "matchKey"])
    .index("by_eventId", ["eventId"]),

  pickLists: defineTable({
    eventId: v.id("events"),
    ownerId: v.id("users"),
    name: v.string(),
    isPrimary: v.boolean(),
    t1: v.array(v.number()),
    t2: v.array(v.number()),
    t3: v.array(v.number()),
    dnp: v.array(v.number()),
    updatedAt: v.number(),
  })
    .index("by_eventId_and_ownerId", ["eventId", "ownerId"])
    .index("by_eventId_and_isPrimary", ["eventId", "isPrimary"]),

  allianceState: defineTable({
    eventId: v.id("events"),
    alliances: v.array(
      v.object({
        seed: v.number(),
        captain: v.optional(v.number()),
        pick1: v.optional(v.number()),
        pick2: v.optional(v.number()),
        backup: v.optional(v.number()),
      }),
    ),
    declined: v.array(v.number()),
    activeSeed: v.number(),
    round: allianceRound,
    updatedBy: v.optional(v.id("users")),
    updatedAt: v.number(),
  }).index("by_eventId", ["eventId"]),
});
