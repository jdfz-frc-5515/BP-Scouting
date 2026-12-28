import { getAuthUserId } from "@convex-dev/auth/server";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc } from "./_generated/dataModel";
import {
  action,
  internalMutation,
  internalQuery,
  mutation,
  query,
} from "./_generated/server";
import { computeMatchSortOrder, type CompLevel } from "./gameConfig";
import { compLevel as compLevelValidator } from "./schema";
import { requireAdmin, requireUser } from "./users";

const TBA_BASE = "https://www.thebluealliance.com/api/v3";
const STATBOTICS_BASE = "https://api.statbotics.io/v3";
const VALID_COMP_LEVELS = new Set<string>(["pr", "qm", "ef", "qf", "sf", "f"]);

async function tbaFetch(path: string): Promise<unknown> {
  const key = process.env.TBA_API_KEY;
  if (!key) {
    throw new Error(
      "TBA_API_KEY is not set in the Convex deployment environment",
    );
  }
  const res = await fetch(`${TBA_BASE}${path}`, {
    headers: { "X-TBA-Auth-Key": key },
  });
  if (!res.ok) {
    throw new Error(`TBA ${path} failed: ${res.status} ${res.statusText}`);
  }
  return await res.json();
}

async function statboticsFetch(path: string): Promise<unknown> {
  const res = await fetch(`${STATBOTICS_BASE}${path}`);
  if (!res.ok) {
    throw new Error(
      `Statbotics ${path} failed: ${res.status} ${res.statusText}`,
    );
  }
  return await res.json();
}

function asRecord(val: unknown): Record<string, unknown> | null {
  return val !== null && typeof val === "object" && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : null;
}

function extractNumber(val: unknown): number | undefined {
  if (typeof val === "number" && Number.isFinite(val)) return val;
  const obj = asRecord(val);
  if (obj && typeof obj.mean === "number" && Number.isFinite(obj.mean)) {
    return obj.mean;
  }
  return undefined;
}

type TbaTeam = {
  key: string;
  team_number: number;
  nickname: string | null;
  city: string | null;
  state_prov: string | null;
  country: string | null;
};

type TbaMatch = {
  key: string;
  comp_level: string;
  set_number?: number;
  match_number: number;
  time: number | null;
  winning_alliance?: string;
  alliances: {
    red: { team_keys: string[]; score?: number };
    blue: { team_keys: string[]; score?: number };
  };
};

type TbaEvent = { name: string; year: number };

type ParsedRanking = {
  number: number;
  tbaRank: number;
  tbaWins?: number;
  tbaLosses?: number;
  tbaTies?: number;
  tbaRankingScore?: number;
  tbaMatchesPlayed?: number;
};

type ParsedScore = {
  matchKey: string;
  compLevel: CompLevel;
  setNumber: number;
  matchNumber: number;
  sortOrder: number;
  redTeams: number[];
  blueTeams: number[];
  scheduledTime?: number;
  redScore?: number;
  blueScore?: number;
  winningAlliance?: "red" | "blue" | "tie";
};

type ParsedEpa = {
  number: number;
  epaTotal?: number;
  epaAuto?: number;
  epaTeleop?: number;
  epaEndgame?: number;
  epaUnitless?: number;
  epaNorm?: number;
};

function parseTbaMatches(raw: unknown): ParsedScore[] {
  if (!Array.isArray(raw)) return [];
  const toNumber = (teamKey: string) => Number(teamKey.replace("frc", ""));
  const out: ParsedScore[] = [];
  for (const item of raw) {
    const m = item as TbaMatch;
    if (!VALID_COMP_LEVELS.has(m.comp_level)) continue;
    const compLevel = m.comp_level as CompLevel;
    const setNumber =
      typeof m.set_number === "number" && m.set_number > 0 ? m.set_number : 1;
    const matchNumber = m.match_number;
    const redRaw = m.alliances.red.score;
    const blueRaw = m.alliances.blue.score;
    const redScore = typeof redRaw === "number" && redRaw >= 0 ? redRaw : undefined;
    const blueScore =
      typeof blueRaw === "number" && blueRaw >= 0 ? blueRaw : undefined;
    let winningAlliance: "red" | "blue" | "tie" | undefined;
    if (m.winning_alliance === "red" || m.winning_alliance === "blue") {
      winningAlliance = m.winning_alliance;
    } else if (redScore !== undefined && blueScore !== undefined && redScore === blueScore) {
      winningAlliance = "tie";
    }
    out.push({
      matchKey: m.key,
      compLevel,
      setNumber,
      matchNumber,
      sortOrder: computeMatchSortOrder(compLevel, setNumber, matchNumber),
      redTeams: m.alliances.red.team_keys.map(toNumber),
      blueTeams: m.alliances.blue.team_keys.map(toNumber),
      scheduledTime: m.time !== null ? m.time * 1000 : undefined,
      redScore,
      blueScore,
      winningAlliance,
    });
  }
  return out.sort((a, b) => a.sortOrder - b.sortOrder);
}

function parseTbaRankings(raw: unknown): ParsedRanking[] {
  const root = asRecord(raw);
  const rows = root?.rankings;
  if (!Array.isArray(rows)) return [];
  const out: ParsedRanking[] = [];
  for (const row of rows) {
    const r = asRecord(row);
    if (!r || typeof r.team_key !== "string" || typeof r.rank !== "number") {
      continue;
    }
    const number = Number(r.team_key.replace("frc", ""));
    if (!Number.isFinite(number)) continue;
    const record = asRecord(r.record);
    const sortOrders = Array.isArray(r.sort_orders) ? r.sort_orders : [];
    const rs =
      typeof sortOrders[0] === "number" && Number.isFinite(sortOrders[0])
        ? sortOrders[0]
        : undefined;
    out.push({
      number,
      tbaRank: r.rank,
      tbaWins: typeof record?.wins === "number" ? record.wins : undefined,
      tbaLosses: typeof record?.losses === "number" ? record.losses : undefined,
      tbaTies: typeof record?.ties === "number" ? record.ties : undefined,
      tbaRankingScore: rs,
      tbaMatchesPlayed:
        typeof r.matches_played === "number" ? r.matches_played : undefined,
    });
  }
  return out;
}

function parseStatboticsTeamEvents(raw: unknown): ParsedEpa[] {
  if (!Array.isArray(raw)) return [];
  const out: ParsedEpa[] = [];
  for (const item of raw) {
    const obj = asRecord(item);
    if (!obj) continue;
    const number =
      typeof obj.team === "number" && Number.isFinite(obj.team)
        ? obj.team
        : typeof obj.team_number === "number" && Number.isFinite(obj.team_number)
          ? obj.team_number
          : undefined;
    if (number === undefined) continue;

    const epa = asRecord(obj.epa);
    const breakdown = asRecord(epa?.breakdown);
    const epaTotal =
      extractNumber(epa?.total_points) ??
      extractNumber(epa?.mean) ??
      extractNumber(obj.epa_end) ??
      extractNumber(obj.epa_mean);
    const epaAuto =
      extractNumber(breakdown?.auto_points) ??
      extractNumber(breakdown?.auto) ??
      extractNumber(epa?.auto_points) ??
      extractNumber(epa?.auto);
    const epaTeleop =
      extractNumber(breakdown?.teleop_points) ??
      extractNumber(breakdown?.teleop) ??
      extractNumber(epa?.teleop_points) ??
      extractNumber(epa?.teleop);
    const epaEndgame =
      extractNumber(breakdown?.endgame_points) ??
      extractNumber(breakdown?.endgame) ??
      extractNumber(epa?.endgame_points) ??
      extractNumber(epa?.endgame);
    const epaUnitless = extractNumber(epa?.unitless);
    const epaNorm = extractNumber(epa?.norm);

    if (
      epaTotal === undefined &&
      epaAuto === undefined &&
      epaTeleop === undefined &&
      epaEndgame === undefined &&
      epaUnitless === undefined &&
      epaNorm === undefined
    ) {
      continue;
    }
    out.push({
      number,
      epaTotal,
      epaAuto,
      epaTeleop,
      epaEndgame,
      epaUnitless,
      epaNorm,
    });
  }
  return out;
}

const rankingValidator = v.object({
  number: v.number(),
  tbaRank: v.number(),
  tbaWins: v.optional(v.number()),
  tbaLosses: v.optional(v.number()),
  tbaTies: v.optional(v.number()),
  tbaRankingScore: v.optional(v.number()),
  tbaMatchesPlayed: v.optional(v.number()),
});

const epaValidator = v.object({
  number: v.number(),
  epaTotal: v.optional(v.number()),
  epaAuto: v.optional(v.number()),
  epaTeleop: v.optional(v.number()),
  epaEndgame: v.optional(v.number()),
  epaUnitless: v.optional(v.number()),
  epaNorm: v.optional(v.number()),
});

const matchValidator = v.object({
  matchKey: v.string(),
  compLevel: compLevelValidator,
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
});

export const listEvents = query({
  args: {},
  handler: async (ctx) => {
    await requireUser(ctx);
    return await ctx.db.query("events").take(100);
  },
});

export const activeEvent = query({
  args: {},
  handler: async (ctx) => {
    await requireUser(ctx);
    return await ctx.db
      .query("events")
      .withIndex("by_isActive", (q) => q.eq("isActive", true))
      .first();
  },
});

export const setActiveEvent = mutation({
  args: { eventId: v.id("events") },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const events = await ctx.db.query("events").take(100);
    for (const e of events) {
      if (e.isActive && e._id !== args.eventId) {
        await ctx.db.patch(e._id, { isActive: false });
      }
    }
    await ctx.db.patch(args.eventId, { isActive: true });
    return null;
  },
});

export const assertAdmin = internalQuery({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    return null;
  },
});

export const getEventById = internalQuery({
  args: { eventId: v.id("events") },
  handler: async (ctx, args): Promise<Doc<"events"> | null> => {
    return await ctx.db.get(args.eventId);
  },
});

export const importEvent = action({
  args: { eventKey: v.string() },
  handler: async (
    ctx,
    args,
  ): Promise<{
    name: string;
    teamCount: number;
    matchCount: number;
    practiceCount: number;
    qualCount: number;
    playoffCount: number;
  }> => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) throw new Error("Not signed in");
    await ctx.runQuery(internal.events.assertAdmin, {});

    const eventKey = args.eventKey.trim().toLowerCase();
    const event = (await tbaFetch(`/event/${eventKey}`)) as TbaEvent;
    const teams = (await tbaFetch(
      `/event/${eventKey}/teams/simple`,
    )) as TbaTeam[];
    const rawMatches = await tbaFetch(`/event/${eventKey}/matches/simple`);
    const matches = parseTbaMatches(rawMatches);

    let rankings: ParsedRanking[] = [];
    let tbaSynced = false;
    try {
      rankings = parseTbaRankings(
        await tbaFetch(`/event/${eventKey}/rankings`),
      );
      tbaSynced = true;
    } catch {
      // Rankings may not be published before quals start.
    }

    let epaRows: ParsedEpa[] = [];
    let statboticsSynced = false;
    try {
      epaRows = parseStatboticsTeamEvents(
        await statboticsFetch(`/team_events?event=${encodeURIComponent(eventKey)}`),
      );
      statboticsSynced = true;
    } catch {
      // Statbotics may not have data for new or private events yet.
    }

    await ctx.runMutation(internal.events.saveImport, {
      eventKey,
      name: event.name,
      year: event.year,
      teams: teams.map((t) => ({
        teamKey: t.key,
        number: t.team_number,
        nickname: t.nickname ?? `Team ${t.team_number}`,
        city: t.city ?? undefined,
        stateProv: t.state_prov ?? undefined,
        country: t.country ?? undefined,
      })),
      matches,
      rankings,
      epaRows,
      tbaSynced,
      statboticsSynced,
    });

    const practiceCount = matches.filter((m) => m.compLevel === "pr").length;
    const qualCount = matches.filter((m) => m.compLevel === "qm").length;
    const playoffCount = matches.length - practiceCount - qualCount;

    return {
      name: event.name,
      teamCount: teams.length,
      matchCount: matches.length,
      practiceCount,
      qualCount,
      playoffCount,
    };
  },
});

export const saveImport = internalMutation({
  args: {
    eventKey: v.string(),
    name: v.string(),
    year: v.number(),
    teams: v.array(
      v.object({
        teamKey: v.string(),
        number: v.number(),
        nickname: v.string(),
        city: v.optional(v.string()),
        stateProv: v.optional(v.string()),
        country: v.optional(v.string()),
      }),
    ),
    matches: v.array(matchValidator),
    rankings: v.array(rankingValidator),
    epaRows: v.array(epaValidator),
    tbaSynced: v.boolean(),
    statboticsSynced: v.boolean(),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    let event = await ctx.db
      .query("events")
      .withIndex("by_key", (q) => q.eq("key", args.eventKey))
      .first();
    if (event === null) {
      const anyEvent = await ctx.db.query("events").first();
      const id = await ctx.db.insert("events", {
        key: args.eventKey,
        name: args.name,
        year: args.year,
        isActive: anyEvent === null,
        lastTbaSyncAt: now,
        lastStatboticsSyncAt: args.statboticsSynced ? now : undefined,
      });
      event = (await ctx.db.get(id))!;
    } else {
      await ctx.db.patch(event._id, {
        name: args.name,
        year: args.year,
        lastTbaSyncAt: args.tbaSynced ? now : event.lastTbaSyncAt ?? now,
        lastStatboticsSyncAt: args.statboticsSynced
          ? now
          : event.lastStatboticsSyncAt,
      });
    }

    const rankingByNum = new Map(args.rankings.map((r) => [r.number, r]));
    const epaByNum = new Map(args.epaRows.map((e) => [e.number, e]));

    for (const t of args.teams) {
      const ranking = rankingByNum.get(t.number);
      const epa = epaByNum.get(t.number);
      const patch = {
        ...t,
        ...(ranking
          ? {
              tbaRank: ranking.tbaRank,
              tbaWins: ranking.tbaWins,
              tbaLosses: ranking.tbaLosses,
              tbaTies: ranking.tbaTies,
              tbaRankingScore: ranking.tbaRankingScore,
              tbaMatchesPlayed: ranking.tbaMatchesPlayed,
            }
          : {}),
        ...(epa
          ? {
              epaTotal: epa.epaTotal,
              epaAuto: epa.epaAuto,
              epaTeleop: epa.epaTeleop,
              epaEndgame: epa.epaEndgame,
              epaUnitless: epa.epaUnitless,
              epaNorm: epa.epaNorm,
              epaUpdatedAt: now,
            }
          : {}),
      };
      const existing = await ctx.db
        .query("teams")
        .withIndex("by_eventId_and_number", (q) =>
          q.eq("eventId", event._id).eq("number", t.number),
        )
        .first();
      if (existing === null) {
        await ctx.db.insert("teams", { eventId: event._id, ...patch });
      } else {
        await ctx.db.patch(existing._id, patch);
      }
    }

    for (const m of args.matches) {
      const existing = await ctx.db
        .query("matches")
        .withIndex("by_eventId_and_matchKey", (q) =>
          q.eq("eventId", event._id).eq("matchKey", m.matchKey),
        )
        .first();
      if (existing === null) {
        await ctx.db.insert("matches", { eventId: event._id, ...m });
      } else {
        await ctx.db.patch(existing._id, m);
      }
    }
    return null;
  },
});

export const syncLiveStats = action({
  args: { eventId: v.id("events") },
  handler: async (
    ctx,
    args,
  ): Promise<{
    rankingsUpdated: number;
    scoresUpdated: number;
    epaUpdated: number;
    warnings: string[];
  }> => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) throw new Error("Not signed in");
    await ctx.runQuery(internal.events.assertAdmin, {});

    const event: Doc<"events"> | null = await ctx.runQuery(
      internal.events.getEventById,
      { eventId: args.eventId },
    );
    if (event === null) throw new Error("Event not found");

    const warnings: string[] = [];
    let rankings: ParsedRanking[] = [];
    let matches: ParsedScore[] = [];
    let epaRows: ParsedEpa[] = [];
    let tbaSynced = false;
    let statboticsSynced = false;

    try {
      rankings = parseTbaRankings(
        await tbaFetch(`/event/${event.key}/rankings`),
      );
      tbaSynced = true;
    } catch (err) {
      warnings.push(
        `TBA rankings: ${err instanceof Error ? err.message : String(err)}`,
      );
    }

    try {
      matches = parseTbaMatches(
        await tbaFetch(`/event/${event.key}/matches/simple`),
      );
      tbaSynced = true;
    } catch (err) {
      warnings.push(
        `TBA scores: ${err instanceof Error ? err.message : String(err)}`,
      );
    }

    try {
      epaRows = parseStatboticsTeamEvents(
        await statboticsFetch(
          `/team_events?event=${encodeURIComponent(event.key)}`,
        ),
      );
      statboticsSynced = true;
    } catch (err) {
      warnings.push(
        `Statbotics EPA: ${err instanceof Error ? err.message : String(err)}`,
      );
    }

    const applied: {
      rankingsUpdated: number;
      scoresUpdated: number;
      epaUpdated: number;
    } = await ctx.runMutation(internal.events.applyLiveStats, {
      eventId: args.eventId,
      rankings,
      matches,
      epaRows,
      tbaSynced,
      statboticsSynced,
    });

    return { ...applied, warnings };
  },
});

export const applyLiveStats = internalMutation({
  args: {
    eventId: v.id("events"),
    rankings: v.array(rankingValidator),
    matches: v.array(matchValidator),
    epaRows: v.array(epaValidator),
    tbaSynced: v.boolean(),
    statboticsSynced: v.boolean(),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const event = await ctx.db.get(args.eventId);
    if (event === null) throw new Error("Event not found");

    let rankingsUpdated = 0;
    for (const r of args.rankings) {
      const team = await ctx.db
        .query("teams")
        .withIndex("by_eventId_and_number", (q) =>
          q.eq("eventId", args.eventId).eq("number", r.number),
        )
        .first();
      if (team === null) continue;
      await ctx.db.patch(team._id, {
        tbaRank: r.tbaRank,
        tbaWins: r.tbaWins,
        tbaLosses: r.tbaLosses,
        tbaTies: r.tbaTies,
        tbaRankingScore: r.tbaRankingScore,
        tbaMatchesPlayed: r.tbaMatchesPlayed,
      });
      rankingsUpdated += 1;
    }

    let scoresUpdated = 0;
    for (const m of args.matches) {
      const existing = await ctx.db
        .query("matches")
        .withIndex("by_eventId_and_matchKey", (q) =>
          q.eq("eventId", args.eventId).eq("matchKey", m.matchKey),
        )
        .first();
      if (existing === null) {
        await ctx.db.insert("matches", { eventId: args.eventId, ...m });
      } else {
        await ctx.db.patch(existing._id, m);
      }
      scoresUpdated += 1;
    }

    let epaUpdated = 0;
    for (const e of args.epaRows) {
      const team = await ctx.db
        .query("teams")
        .withIndex("by_eventId_and_number", (q) =>
          q.eq("eventId", args.eventId).eq("number", e.number),
        )
        .first();
      if (team === null) continue;
      await ctx.db.patch(team._id, {
        epaTotal: e.epaTotal,
        epaAuto: e.epaAuto,
        epaTeleop: e.epaTeleop,
        epaEndgame: e.epaEndgame,
        epaUnitless: e.epaUnitless,
        epaNorm: e.epaNorm,
        epaUpdatedAt: now,
      });
      epaUpdated += 1;
    }

    await ctx.db.patch(args.eventId, {
      lastTbaSyncAt: args.tbaSynced ? now : event.lastTbaSyncAt,
      lastStatboticsSyncAt: args.statboticsSynced
        ? now
        : event.lastStatboticsSyncAt,
    });

    return { rankingsUpdated, scoresUpdated, epaUpdated };
  },
});
