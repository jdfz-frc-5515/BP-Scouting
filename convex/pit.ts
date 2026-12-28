import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { metricsRecord } from "./schema";
import { requireUser } from "./users";

export const getReport = query({
  args: { eventId: v.id("events"), teamNumber: v.number() },
  handler: async (ctx, args) => {
    await requireUser(ctx);
    const pit = await ctx.db
      .query("pitReports")
      .withIndex("by_eventId_and_teamNumber", (q) =>
        q.eq("eventId", args.eventId).eq("teamNumber", args.teamNumber),
      )
      .first();
    if (pit === null) return null;
    return {
      ...pit,
      photoUrl: pit.photoStorageId
        ? await ctx.storage.getUrl(pit.photoStorageId)
        : null,
    };
  },
});

export const generateUploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    await requireUser(ctx);
    return await ctx.storage.generateUploadUrl();
  },
});

export const submitReport = mutation({
  args: {
    eventId: v.id("events"),
    teamNumber: v.number(),
    answers: metricsRecord,
    photoStorageId: v.optional(v.id("_storage")),
    notes: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const { eventId, teamNumber, ...fields } = args;
    const existing = await ctx.db
      .query("pitReports")
      .withIndex("by_eventId_and_teamNumber", (q) =>
        q.eq("eventId", eventId).eq("teamNumber", teamNumber),
      )
      .first();
    if (existing === null) {
      await ctx.db.insert("pitReports", {
        eventId,
        teamNumber,
        scoutId: user._id,
        answers: fields.answers,
        photoStorageId: fields.photoStorageId,
        notes: fields.notes,
        updatedAt: Date.now(),
      });
    } else {
      await ctx.db.patch(existing._id, {
        scoutId: user._id,
        answers: fields.answers,
        // Keep the existing photo when a subsequent edit does not replace it.
        photoStorageId: fields.photoStorageId ?? existing.photoStorageId,
        notes: fields.notes,
        updatedAt: Date.now(),
      });
    }
    return null;
  },
});
