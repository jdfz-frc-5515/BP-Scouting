import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query, type QueryCtx } from "./_generated/server";
import { superAlliance } from "./schema";
import { requireUser } from "./users";

async function attachAuthorNames(ctx: QueryCtx, notes: Doc<"superNotes">[]) {
  const names = new Map<Id<"users">, string>();
  const out = [];
  for (const n of notes) {
    let authorName = names.get(n.authorId);
    if (authorName === undefined) {
      const user = await ctx.db.get(n.authorId);
      authorName = user?.name ?? user?.email ?? "unknown";
      names.set(n.authorId, authorName);
    }
    out.push({ ...n, authorName });
  }
  return out;
}

export const listByMatch = query({
  args: { eventId: v.id("events"), matchKey: v.string() },
  handler: async (ctx, args) => {
    await requireUser(ctx);
    const notes = await ctx.db
      .query("superNotes")
      .withIndex("by_eventId_and_matchKey", (q) =>
        q.eq("eventId", args.eventId).eq("matchKey", args.matchKey),
      )
      .take(100);
    return await attachAuthorNames(
      ctx,
      notes.sort((a, b) => b.updatedAt - a.updatedAt),
    );
  },
});

export const listByEvent = query({
  args: { eventId: v.id("events") },
  handler: async (ctx, args) => {
    await requireUser(ctx);
    const notes = await ctx.db
      .query("superNotes")
      .withIndex("by_eventId", (q) => q.eq("eventId", args.eventId))
      .take(500);
    return await attachAuthorNames(
      ctx,
      notes.sort((a, b) => b.updatedAt - a.updatedAt),
    );
  },
});

export const saveNote = mutation({
  args: {
    eventId: v.id("events"),
    matchKey: v.string(),
    alliance: superAlliance,
    focusTeams: v.array(v.number()),
    notes: v.string(),
    noteId: v.optional(v.id("superNotes")),
  },
  handler: async (ctx, args) => {
    const me = await requireUser(ctx);
    const text = args.notes.trim();
    if (!text) throw new Error("Note cannot be empty");
    const focusTeams = [...new Set(args.focusTeams)];

    if (args.noteId !== undefined) {
      const existing = await ctx.db.get(args.noteId);
      if (existing === null) throw new Error("Note not found");
      if (existing.authorId !== me._id && me.role !== "admin") {
        throw new Error("Not allowed to edit this note");
      }
      await ctx.db.patch(args.noteId, {
        alliance: args.alliance,
        focusTeams,
        notes: text,
        updatedAt: Date.now(),
      });
      return args.noteId;
    }

    return await ctx.db.insert("superNotes", {
      eventId: args.eventId,
      matchKey: args.matchKey,
      alliance: args.alliance,
      authorId: me._id,
      focusTeams,
      notes: text,
      updatedAt: Date.now(),
    });
  },
});

export const deleteNote = mutation({
  args: { noteId: v.id("superNotes") },
  handler: async (ctx, args) => {
    const me = await requireUser(ctx);
    const existing = await ctx.db.get(args.noteId);
    if (existing === null) return null;
    if (existing.authorId !== me._id && me.role !== "admin") {
      throw new Error("Not allowed to delete this note");
    }
    await ctx.db.delete(args.noteId);
    return null;
  },
});
