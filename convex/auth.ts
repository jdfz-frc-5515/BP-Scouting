import { Password } from "@convex-dev/auth/providers/Password";
import { convexAuth } from "@convex-dev/auth/server";
import { ConvexError } from "convex/values";
import type { DataModel } from "./_generated/dataModel";

export const { auth, signIn, signOut, store, isAuthenticated } = convexAuth({
  providers: [
    Password<DataModel>({
      profile(params) {
        const email = String(params.email ?? "").trim().toLowerCase();
        if (params.flow === "signUp") {
          const expected = process.env.TEAM_INVITE_CODE?.trim() || "5515";
          const provided = String(params.inviteCode ?? "").trim();
          if (provided !== expected) {
            throw new ConvexError("Invalid team invite code");
          }
        }
        const rawName = typeof params.name === "string" ? params.name.trim() : "";
        return {
          email,
          name: rawName || undefined,
        };
      },
    }),
  ],
});
