import { getHostServiceClientByUrl } from "renderer/lib/host-service-client";
import { useLocalHostService } from "renderer/routes/_authenticated/providers/LocalHostServiceProvider";
import { anvilDemoClient } from "./client";
import { useAnvilDemoStore } from "./store";

export function useAnvilHost() {
	const { activeHostUrl } = useLocalHostService();
	const demoId = useAnvilDemoStore((state) => state.demo?.id);
	return {
		activeHostUrl: demoId ? `demo:${demoId}` : activeHostUrl,
		client: demoId
			? anvilDemoClient
			: activeHostUrl
				? getHostServiceClientByUrl(activeHostUrl)
				: null,
		isDemo: demoId !== undefined,
	};
}
