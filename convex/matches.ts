import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query } from "./_generated/server";
import {
  TEAM_NUMBER,
  computeMatchSortOrder,
  defaultMatchMetrics,
} from "./gameConfig";
import { claimRole, metricsRecord } from "./schema";
import { requireAdmin, requireUser } from "./users";

export const listMatches = query({
  args: { eventId: v.id("events") },
  handler: async (ctx, args) => {
    const me = await requireUser(ctx);
    const matches = await ctx.db
      .query("matches")
      .withIndex("by_eventId_and_sortOrder", (q) =>
        q.eq("eventId", args.eventId),
      )
      .take(300);
    const reports = await ctx.db
      .query("matchReports")
      .withIndex("by_eventId_and_matchKey", (q) =>
        q.eq("eventId", args.eventId),
      )
      .take(2000);
    const superNotes = await ctx.db
      .query("superNotes")
      .withIndex("by_eventId", (q) => q.eq("eventId", args.eventId))
      .take(500);

    const reportsByMatch = new Map<string, Doc<"matchReports">[]>();
    for (const r of reports) {
      const list = reportsByMatch.get(r.matchKey) ?? [];
      list.push(r);
      reportsByMatch.set(r.matchKey, list);
    }

    const superCountByMatch = new Map<string, number>();
    for (const note of superNotes) {
      superCountByMatch.set(
        note.matchKey,
        (superCountByMatch.get(note.matchKey) ?? 0) + 1,
      );
    }

    return matches
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((m) => {
        const rs = reportsByMatch.get(m.matchKey) ?? [];
        return {
          ...m,
          submittedCount: rs.filter((r) => r.status === "submitted").length,
          primarySubmittedCount: rs.filter(
            (r) => r.claimRole === "primary" && r.status === "submitted",
          ).length,
          secondaryCount: rs.filter((r) => r.claimRole === "secondary").length,
          claimedCount: rs.filter((r) => r.status === "claimed").length,
          myClaims: rs
            .filter((r) => r.scoutId === me._id)
            .map((r) => ({
              teamNumber: r.teamNumber,
              reportId: r._id,
              claimRole: r.claimRole,
              status: r.status,
            })),
          hasTeam5515:
            m.redTeams.includes(TEAM_NUMBER) ||
            m.blueTeams.includes(TEAM_NUMBER),
          superNoteCount: superCountByMatch.get(m.matchKey) ?? 0,
        };
      });
  },
});

export const matchBoard = query({
  args: { eventId: v.id("events"), matchKey: v.string() },
  handler: async (ctx, args) => {
    const me = await requireUser(ctx);
    const match = await ctx.db
      .query("matches")
      .withIndex("by_eventId_and_matchKey", (q) =>
        q.eq("eventId", args.eventId).eq("matchKey", args.matchKey),
      )
      .first();
    if (match === null) return null;

    const reports = await ctx.db
      .query("matchReports")
      .withIndex("by_eventId_and_matchKey", (q) =>
        q.eq("eventId", args.eventId).eq("matchKey", args.matchKey),
      )
      .take(100);

    const teams = await ctx.db
      .query("teams")
      .withIndex("by_eventId", (q) => q.eq("eventId", args.eventId))
      .take(200);
    const nicknameByNum = new Map(teams.map((t) => [t.number, t.nickname]));

    const scoutNames = new Map<Id<"users">, string>();
    const getScoutName = async (scoutId: Id<"users">) => {
      const cached = scoutNames.get(scoutId);
      if (cached !== undefined) return cached;
      const scout = await ctx.db.get(scoutId);
      const label = scout?.name ?? scout?.email ?? "unknown";
      scoutNames.set(scoutId, label);
      return label;
    };

    const buildSlot = async (teamNumber: number, alliance: "red" | "blue") => {
      const teamReports = reports.filter((r) => r.teamNumber === teamNumber);
      const primaryDoc =
        teamReports.find((r) => r.claimRole === "primary") ?? null;
      const secondaryDocs = teamReports.filter(
        (r) => r.claimRole === "secondary",
      );
      const mine =
        primaryDoc?.scoutId === me._id
          ? primaryDoc
          : (secondaryDocs.find((r) => r.scoutId === me._id) ?? null);

      const primaryReport = primaryDoc
        ? {
            _id: primaryDoc._id,
            status: primaryDoc.status,
            scoutId: primaryDoc.scoutId,
            scoutName: await getScoutName(primaryDoc.scoutId),
          }
        : null;

      const secondaryReports = await Promise.all(
        secondaryDocs.map(async (r) => ({
          _id: r._id,
          status: r.status,
          scoutId: r.scoutId,
          scoutName: await getScoutName(r.scoutId),
        })),
      );

      return {
        teamNumber,
        alliance,
        nickname: nicknameByNum.get(teamNumber) ?? null,
        primaryReport,
        secondaryReports,
        myReport: mine
          ? { _id: mine._id, status: mine.status, claimRole: mine.claimRole }
          : null,
      };
    };

    return {
      match,
      slots: [
        ...(await Promise.all(match.redTeams.map((t) => buildSlot(t, "red")))),
        ...(await Promise.all(match.blueTeams.map((t) => buildSlot(t, "blue")))),
      ],
    };
  },
});

// Primary claims lock one scout per robot per match; secondary mode lets
// training / verification scouts co-scout without colliding with primary.
export const claimRobot = mutation({
  args: {
    eventId: v.id("events"),
    matchKey: v.string(),
    teamNumber: v.number(),
    mode: v.optional(claimRole),
  },
  handler: async (ctx, args) => {
    const me = await requireUser(ctx);
    const mode = args.mode ?? "primary";
    const match = await ctx.db
      .query("matches")
      .withIndex("by_eventId_and_matchKey", (q) =>
        q.eq("eventId", args.eventId).eq("matchKey", args.matchKey),
      )
      .first();
    if (match === null) throw new Error("Match not found");

    const alliance = match.redTeams.includes(args.teamNumber)
      ? "red"
      : match.blueTeams.includes(args.teamNumber)
        ? "blue"
        : null;
    if (alliance === null) throw new Error("Team is not in this match");

    const existingForRobot = await ctx.db
      .query("matchReports")
      .withIndex("by_eventId_and_matchKey_and_teamNumber", (q) =>
        q
          .eq("eventId", args.eventId)
          .eq("matchKey", args.matchKey)
          .eq("teamNumber", args.teamNumber),
      )
      .take(50);

    const existingMine = existingForRobot.find((r) => r.scoutId === me._id);
    if (existingMine !== undefined) return existingMine._id;

    if (mode === "primary") {
      const primary = await ctx.db
        .query("matchReports")
        .withIndex("by_eventId_and_matchKey_and_teamNumber_and_claimRole", (q) =>
          q
            .eq("eventId", args.eventId)
            .eq("matchKey", args.matchKey)
            .eq("teamNumber", args.teamNumber)
            .eq("claimRole", "primary"),
        )
        .first();
      if (primary !== null) {
        const scout = await ctx.db.get(primary.scoutId);
        throw new Error(
          `Already ${primary.status} by ${scout?.name ?? scout?.email ?? "another scout"}`,
        );
      }
    }

    return await ctx.db.insert("matchReports", {
      eventId: args.eventId,
      matchKey: match.matchKey,
      compLevel: match.compLevel,
      matchNumber: match.matchNumber,
      sortOrder: match.sortOrder,
      teamNumber: args.teamNumber,
      alliance,
      scoutId: me._id,
      claimRole: mode,
      status: "claimed",
      metrics: defaultMatchMetrics(),
      playedDefense: false,
      driverRating: 5,
      tags: [],
      autoNotes: "",
      teleopNotes: "",
      endgameNotes: "",
      updatedAt: Date.now(),
    });
  },
});

export const releaseClaim = mutation({
  args: { reportId: v.id("matchReports") },
  handler: async (ctx, args) => {
    const me = await requireUser(ctx);
    const report = await ctx.db.get(args.reportId);
    if (report === null) return null;
    if (report.scoutId !== me._id && me.role !== "admin") {
      throw new Error("Not your claim");
    }
    if (report.status === "submitted") throw new Error("Already submitted");
    await ctx.db.delete(args.reportId);
    return null;
  },
});

export const getReport = query({
  args: { reportId: v.id("matchReports") },
  handler: async (ctx, args) => {
    await requireUser(ctx);
    return await ctx.db.get(args.reportId);
  },
});

export const submitReport = mutation({
  args: {
    reportId: v.id("matchReports"),
    metrics: metricsRecord,
    playedDefense: v.boolean(),
    driverRating: v.number(),
    defenseRating: v.optional(v.number()),
    tags: v.array(v.string()),
    autoNotes: v.string(),
    teleopNotes: v.string(),
    endgameNotes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const me = await requireUser(ctx);
    const { reportId, ...fields } = args;
    const report = await ctx.db.get(reportId);
    if (report === null) throw new Error("Report not found");
    if (report.scoutId !== me._id && me.role !== "admin") {
      throw new Error("Not allowed to edit this report");
    }
    if (fields.driverRating < 1 || fields.driverRating > 10) {
      throw new Error("Driver rating must be 1-10");
    }
    if (
      fields.defenseRating !== undefined &&
      (fields.defenseRating < 1 || fields.defenseRating > 10)
    ) {
      throw new Error("Defense rating must be 1-10");
    }
    await ctx.db.patch(reportId, {
      ...fields,
      endgameNotes: fields.endgameNotes ?? report.endgameNotes ?? "",
      defenseRating: fields.playedDefense ? fields.defenseRating : undefined,
      status: "submitted",
      updatedAt: Date.now(),
    });
    return null;
  },
});

export const deleteReport = mutation({
  args: { reportId: v.id("matchReports") },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const report = await ctx.db.get(args.reportId);
    if (report !== null) {
      await ctx.db.delete(args.reportId);
    }
    return null;
  },
});

export const addPracticeMatch = mutation({
  args: {
    eventId: v.id("events"),
    matchNumber: v.number(),
    redTeams: v.array(v.number()),
    blueTeams: v.array(v.number()),
    scheduledTime: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const event = await ctx.db.get(args.eventId);
    if (event === null) throw new Error("Event not found");
    if (!Number.isInteger(args.matchNumber) || args.matchNumber < 1) {
      throw new Error("Practice match number must be a positive integer");
    }
    if (args.redTeams.length !== 3 || args.blueTeams.length !== 3) {
      throw new Error("Each alliance must have 3 teams");
    }

    const matchKey = `${event.key}_pr${args.matchNumber}`;
    const existing = await ctx.db
      .query("matches")
      .withIndex("by_eventId_and_matchKey", (q) =>
        q.eq("eventId", args.eventId).eq("matchKey", matchKey),
      )
      .first();
    if (existing !== null) {
      throw new Error(`Practice match P${args.matchNumber} already exists`);
    }

    return await ctx.db.insert("matches", {
      eventId: args.eventId,
      matchKey,
      compLevel: "pr",
      setNumber: 1,
      matchNumber: args.matchNumber,
      sortOrder: computeMatchSortOrder("pr", 1, args.matchNumber),
      redTeams: args.redTeams,
      blueTeams: args.blueTeams,
      scheduledTime: args.scheduledTime,
    });
  },
});
