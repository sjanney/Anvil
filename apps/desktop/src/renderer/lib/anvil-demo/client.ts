import type { AppRouter } from "@superset/host-service";
import { createTRPCClient, TRPCClientError } from "@trpc/client";
import { observable } from "@trpc/server/observable";
import { respond } from "./handlers";
import { useAnvilDemoStore } from "./store";

export const anvilDemoClient = createTRPCClient<AppRouter>({
	links: [
		() =>
			({ op }) =>
				observable((observer) => {
					try {
						const { demo, update } = useAnvilDemoStore.getState();
						if (!demo) throw new Error("Demo data is unavailable.");
						const data = respond(op.path, op.input ?? {}, { demo, update });
						observer.next({ result: { data } });
						observer.complete();
					} catch (error) {
						observer.error(
							TRPCClientError.from(
								error instanceof Error ? error : new Error(String(error)),
							),
						);
					}
				}),
	],
});
