import type { AppRouter } from "@superset/host-service";
import type { inferRouterOutputs } from "@trpc/server";

type Teams = inferRouterOutputs<AppRouter>["anvilTeams"];
export type TeamSummary = Teams["list"][number];
export type TeamDetails = Teams["get"];
export type TeamTask = TeamDetails["tasks"][number];
