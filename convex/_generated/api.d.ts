/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as alliance from "../alliance.js";
import type * as auth from "../auth.js";
import type * as dev from "../dev.js";
import type * as events from "../events.js";
import type * as gameConfig from "../gameConfig.js";
import type * as http from "../http.js";
import type * as lib_analytics from "../lib/analytics.js";
import type * as matches from "../matches.js";
import type * as picklists from "../picklists.js";
import type * as pit from "../pit.js";
import type * as superNotes from "../superNotes.js";
import type * as teams from "../teams.js";
import type * as users from "../users.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  alliance: typeof alliance;
  auth: typeof auth;
  dev: typeof dev;
  events: typeof events;
  gameConfig: typeof gameConfig;
  http: typeof http;
  "lib/analytics": typeof lib_analytics;
  matches: typeof matches;
  picklists: typeof picklists;
  pit: typeof pit;
  superNotes: typeof superNotes;
  teams: typeof teams;
  users: typeof users;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
