import type { AppRouter } from "@superset/host-service";
import type { TRPCClient } from "@trpc/client";
import type { DemoData } from "../store";

export interface DemoHost {
	demo: DemoData;
	update: (apply: (demo: DemoData) => DemoData) => void;
}

/** Answers for the procedures of one router. The names and inputs are those of the real host. */
export type DemoHandlers<Router> = {
	[Name in keyof Router]?: Router[Name] extends
		| { query: (input: infer Input, ...rest: never[]) => unknown }
		| { mutate: (input: infer Input, ...rest: never[]) => unknown }
		? (input: Input, host: DemoHost) => unknown
		: DemoHandlers<Router[Name]>;
};

export type HostClient = TRPCClient<AppRouter>;
export type RunHandlers = DemoHandlers<HostClient["anvilRuns"]>;
