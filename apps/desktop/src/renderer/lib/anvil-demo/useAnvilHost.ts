import { msg } from "@lingui/core/macro";
import { i18n } from "@superset/i18n";
import { getHostServiceClientByUrl } from "renderer/lib/host-service-client";
import { useLocalHostService } from "renderer/routes/_authenticated/providers/LocalHostServiceProvider";
import { anvilDemoClient } from "./client";
import { useAnvilDemoStore } from "./store";

const lastHostUrls = new Map<string | null, string>();

export function useAnvilHost() {
	const { activeHostUrl, activeOrganizationId } = useLocalHostService();
	const demoId = useAnvilDemoStore((state) => state.demo?.id);
	// While the host restarts it has no address. The last one keeps what was loaded on screen.
	if (activeHostUrl) lastHostUrls.set(activeOrganizationId, activeHostUrl);
	const url = activeHostUrl ?? lastHostUrls.get(activeOrganizationId) ?? null;
	const client = demoId
		? anvilDemoClient
		: url
			? getHostServiceClientByUrl(url)
			: null;
	return {
		activeHostUrl: demoId ? `demo:${demoId}` : url,
		client,
		/** The client for an action. It fails with a message for the person. */
		requireClient: () => {
			if (client) return client;
			throw new Error(
				i18n._(msg({ message: "The host service is not running" })),
			);
		},
		isDemo: demoId !== undefined,
		isOffline: !demoId && !activeHostUrl && url !== null,
	};
}
