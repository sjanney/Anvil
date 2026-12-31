interface Provider {
	name: string;
	/** Where a person makes an API key. */
	keysUrl: string;
	/** The page of a run at the provider, where a saved model can be deployed. */
	runUrl?: (remoteId: string) => string | null;
}

/** Services that rent GPUs. The host has the client of each, in `anvil-places/clouds.ts`. */
export const providers = {
	runpod: {
		name: "Runpod",
		keysUrl: "https://console.runpod.io/user/credentials",
	},
	baseten: {
		name: "Baseten",
		keysUrl: "https://app.baseten.co/settings/api_keys",
		runUrl: (remoteId) => {
			const [, project, job] =
				/^([A-Za-z0-9_-]+)\/([A-Za-z0-9_-]+)$/.exec(remoteId) ?? [];
			return job
				? `https://app.baseten.co/training/${project}/logs/${job}`
				: null;
		},
	},
} satisfies Record<string, Provider>;

export type ProviderId = keyof typeof providers;
export const providerIds = Object.keys(providers) as [
	ProviderId,
	...ProviderId[],
];

export const providerInfo = (id: ProviderId): Provider => providers[id];

/** The name of a provider, or the ID when this version does not know it. */
export const providerName = (id: string) =>
	(providers as Record<string, Provider>)[id]?.name ?? id;
