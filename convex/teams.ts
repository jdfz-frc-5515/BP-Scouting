import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { query, type QueryCtx } from "./_generated/server";
import { computeTeamStats } from "./lib/analytics";
import { requireUser } from "./users";

function tierOf(
  primary: Doc<"pickLists"> | null,
  teamNumber: number,
): string | null {
  if (primary === null) return null;
  if (primary.t1.includes(teamNumber)) return "Tier 1";
  if (primary.t2.includes(teamNumber)) return "Tier 2";
  if (primary.t3.includes(teamNumber)) return "Tier 3";
  if (primary.dnp.includes(teamNumber)) return "DNP";
  return null;
}

async function resolveUserNames(
  ctx: QueryCtx,
  userIds: Iterable<Id<"users">>,
): Promise<Map<Id<"users">, string>> {
  const names = new Map<Id<"users">, string>();
  for (const userId of userIds) {
    if (names.has(userId)) continue;
    const user = await ctx.db.get(userId);
    names.set(userId, user?.name ?? user?.email ?? "unknown");
  }
  return names;
}

function groupReportsByTeam(reports: Doc<"matchReports">[]) {
  const byTeam = new Map<number, Doc<"matchReports">[]>();
  for (const r of reports) {
    const list = byTeam.get(r.teamNumber) ?? [];
    list.push(r);
    byTeam.set(r.teamNumber, list);
  }
  return byTeam;
}

export const listWithStats = query({
  args: { eventId: v.id("events") },
  handler: async (ctx, args) => {
    await requireUser(ctx);
    const teams = await ctx.db
      .query("teams")
      .withIndex("by_eventId", (q) => q.eq("eventId", args.eventId))
      .take(200);

    const pitReports = await ctx.db
      .query("pitReports")
      .withIndex("by_eventId_and_teamNumber", (q) =>
        q.eq("eventId", args.eventId),
      )
      .take(200);
    const pitByTeam = new Map(pitReports.map((p) => [p.teamNumber, p]));

    const primary = await ctx.db
      .query("pickLists")
      .withIndex("by_eventId_and_isPrimary", (q) =>
        q.eq("eventId", args.eventId).eq("isPrimary", true),
      )
      .first();

    const allReports = await ctx.db
      .query("matchReports")
      .withIndex("by_eventId_and_teamNumber", (q) =>
        q.eq("eventId", args.eventId),
      )
      .take(2000);
    const byTeam = groupReportsByTeam(allReports);

    return teams
      .sort((a, b) => a.number - b.number)
      .map((team) => {
        const pit = pitByTeam.get(team.number) ?? null;
        return {
          ...team,
          pitScouted: pit !== null,
          pitAnswers: pit?.answers ?? null,
          tier: tierOf(primary, team.number),
          stats: computeTeamStats(byTeam.get(team.number) ?? []),
        };
      });
  },
});

export const teamDetail = query({
  args: { eventId: v.id("events"), teamNumber: v.number() },
  handler: async (ctx, args) => {
    await requireUser(ctx);
    const team = await ctx.db
      .query("teams")
      .withIndex("by_eventId_and_number", (q) =>
        q.eq("eventId", args.eventId).eq("number", args.teamNumber),
      )
      .first();
    if (team === null) return null;

    const pit = await ctx.db
      .query("pitReports")
      .withIndex("by_eventId_and_teamNumber", (q) =>
        q.eq("eventId", args.eventId).eq("teamNumber", args.teamNumber),
      )
      .first();

    const reports = (
      await ctx.db
        .query("matchReports")
        .withIndex("by_eventId_and_teamNumber", (q) =>
          q.eq("eventId", args.eventId).eq("teamNumber", args.teamNumber),
        )
        .take(200)
    ).filter((r) => r.status === "submitted");

    const allSuperNotes = await ctx.db
      .query("superNotes")
      .withIndex("by_eventId", (q) => q.eq("eventId", args.eventId))
      .take(500);
    const superNotes = allSuperNotes.filter((n) =>
      n.focusTeams.includes(args.teamNumber),
    );

    const primary = await ctx.db
      .query("pickLists")
      .withIndex("by_eventId_and_isPrimary", (q) =>
        q.eq("eventId", args.eventId).eq("isPrimary", true),
      )
      .first();

    const names = await resolveUserNames(ctx, [
      ...reports.map((r) => r.scoutId),
      ...superNotes.map((n) => n.authorId),
    ]);

    return {
      team,
      pit: pit
        ? {
            ...pit,
            photoUrl: pit.photoStorageId
              ? await ctx.storage.getUrl(pit.photoStorageId)
              : null,
          }
        : null,
      reports: reports
        .sort((a, b) => a.sortOrder - b.sortOrder || a.updatedAt - b.updatedAt)
        .map((r) => ({ ...r, scoutName: names.get(r.scoutId) ?? "unknown" })),
      superNotes: superNotes
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .map((n) => ({ ...n, authorName: names.get(n.authorId) ?? "unknown" })),
      stats: computeTeamStats(reports),
      tier: tierOf(primary, args.teamNumber),
    };
  },
});

export const exportEventData = query({
  args: { eventId: v.id("events") },
  handler: async (ctx, args) => {
    await requireUser(ctx);
    const event = await ctx.db.get(args.eventId);
    if (event === null) return null;

    const teams = await ctx.db
      .query("teams")
      .withIndex("by_eventId", (q) => q.eq("eventId", args.eventId))
      .take(200);
    const pitReports = await ctx.db
      .query("pitReports")
      .withIndex("by_eventId_and_teamNumber", (q) =>
        q.eq("eventId", args.eventId),
      )
      .take(200);
    const matchReports = (
      await ctx.db
        .query("matchReports")
        .withIndex("by_eventId_and_teamNumber", (q) =>
          q.eq("eventId", args.eventId),
        )
        .take(2000)
    ).filter((r) => r.status === "submitted");
    const superNotes = await ctx.db
      .query("superNotes")
      .withIndex("by_eventId", (q) => q.eq("eventId", args.eventId))
      .take(500);
    const primary = await ctx.db
      .query("pickLists")
      .withIndex("by_eventId_and_isPrimary", (q) =>
        q.eq("eventId", args.eventId).eq("isPrimary", true),
      )
      .first();

    const names = await resolveUserNames(ctx, [
      ...matchReports.map((r) => r.scoutId),
      ...pitReports.map((p) => p.scoutId),
      ...superNotes.map((n) => n.authorId),
    ]);
    const byTeam = groupReportsByTeam(matchReports);
    const pitByTeam = new Set(pitReports.map((p) => p.teamNumber));

    return {
      event,
      teams: teams
        .sort((a, b) => a.number - b.number)
        .map((team) => ({
          ...team,
          pitScouted: pitByTeam.has(team.number),
          tier: tierOf(primary, team.number),
          stats: computeTeamStats(byTeam.get(team.number) ?? []),
        })),
      matchReports: matchReports
        .sort((a, b) => a.sortOrder - b.sortOrder || a.teamNumber - b.teamNumber)
        .map((r) => ({ ...r, scoutName: names.get(r.scoutId) ?? "unknown" })),
      pitReports: pitReports
        .sort((a, b) => a.teamNumber - b.teamNumber)
        .map((p) => ({ ...p, scoutName: names.get(p.scoutId) ?? "unknown" })),
      superNotes: superNotes
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .map((n) => ({ ...n, authorName: names.get(n.authorId) ?? "unknown" })),
    };
  },
});
