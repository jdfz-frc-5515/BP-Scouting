import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { mutation, query, type MutationCtx } from "./_generated/server";
import { allianceRound } from "./schema";
import { requireAdmin, requireUser } from "./users";

const ALLIANCE_SLOTS = ["captain", "pick1", "pick2", "backup"] as const;

function emptyAlliances() {
  return Array.from({ length: 8 }, (_, i) => ({ seed: i + 1 }));
}

async function ensureState(
  ctx: MutationCtx,
  eventId: Id<"events">,
  userId: Id<"users">,
) {
  const existing = await ctx.db
    .query("allianceState")
    .withIndex("by_eventId", (q) => q.eq("eventId", eventId))
    .first();
  if (existing !== null) return existing;
  const id = await ctx.db.insert("allianceState", {
    eventId,
    alliances: emptyAlliances(),
    declined: [],
    activeSeed: 1,
    round: "captain",
    updatedBy: userId,
    updatedAt: Date.now(),
  });
  return (await ctx.db.get(id))!;
}

export const getState = query({
  args: { eventId: v.id("events") },
  handler: async (ctx, args) => {
    await requireUser(ctx);
    return await ctx.db
      .query("allianceState")
      .withIndex("by_eventId", (q) => q.eq("eventId", args.eventId))
      .first();
  },
});

export const initState = mutation({
  args: { eventId: v.id("events") },
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx);
    const state = await ensureState(ctx, args.eventId, admin._id);
    return state._id;
  },
});

export const assignSlot = mutation({
  args: {
    eventId: v.id("events"),
    seed: v.number(),
    slot: allianceRound,
    teamNumber: v.union(v.number(), v.null()),
  },
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx);
    if (!Number.isInteger(args.seed) || args.seed < 1 || args.seed > 8) {
      throw new Error("Seed must be 1-8");
    }
    const state = await ensureState(ctx, args.eventId, admin._id);

    const alliances = state.alliances.map((a) => {
      const next = { ...a };
      if (args.teamNumber !== null) {
        for (const key of ALLIANCE_SLOTS) {
          if (next[key] === args.teamNumber) delete next[key];
        }
      }
      if (next.seed === args.seed) {
        if (args.teamNumber === null) delete next[args.slot];
        else next[args.slot] = args.teamNumber;
      }
      return next;
    });

    const declined =
      args.teamNumber === null
        ? state.declined
        : state.declined.filter((n) => n !== args.teamNumber);

    await ctx.db.patch(state._id, {
      alliances,
      declined,
      updatedBy: admin._id,
      updatedAt: Date.now(),
    });
    return null;
  },
});

export const toggleDeclined = mutation({
  args: {
    eventId: v.id("events"),
    teamNumber: v.number(),
  },
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx);
    const state = await ensureState(ctx, args.eventId, admin._id);
    const isDeclined = state.declined.includes(args.teamNumber);
    if (!isDeclined) {
      const assigned = state.alliances.some((a) =>
        ALLIANCE_SLOTS.some((key) => a[key] === args.teamNumber),
      );
      if (assigned) {
        throw new Error(
          `Team ${args.teamNumber} is already assigned to an alliance`,
        );
      }
    }
    const declined = isDeclined
      ? state.declined.filter((n) => n !== args.teamNumber)
      : [...state.declined, args.teamNumber];

    await ctx.db.patch(state._id, {
      declined,
      updatedBy: admin._id,
      updatedAt: Date.now(),
    });
    return null;
  },
});

export const setCursor = mutation({
  args: {
    eventId: v.id("events"),
    activeSeed: v.number(),
    round: allianceRound,
  },
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx);
    if (
      !Number.isInteger(args.activeSeed) ||
      args.activeSeed < 1 ||
      args.activeSeed > 8
    ) {
      throw new Error("Active seed must be 1-8");
    }
    const state = await ensureState(ctx, args.eventId, admin._id);
    await ctx.db.patch(state._id, {
      activeSeed: args.activeSeed,
      round: args.round,
      updatedBy: admin._id,
      updatedAt: Date.now(),
    });
    return null;
  },
});

export const resetState = mutation({
  args: { eventId: v.id("events") },
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx);
    const state = await ensureState(ctx, args.eventId, admin._id);
    await ctx.db.patch(state._id, {
      alliances: emptyAlliances(),
      declined: [],
      activeSeed: 1,
      round: "captain",
      updatedBy: admin._id,
      updatedAt: Date.now(),
    });
    return null;
  },
});
