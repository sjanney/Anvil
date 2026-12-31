import { type ProviderId, providerIds, providers } from "@anvil/core";
import type { HostDb } from "../../db";
import { BasetenClient, type BasetenSettings } from "./baseten";
import {
	type CloudClient,
	type CloudSettings,
	RentedCloud,
} from "./rented-cloud";
import { RunpodClient } from "./runpod";
import type { SecretStore } from "./secrets";
import type { SshSettings } from "./shell";
import type { AnvilSpending } from "./spending";

/** What a test changes for each provider. */
export type ProviderSettings = {
	[Id in ProviderId]?: Id extends "baseten" ? BasetenSettings : CloudSettings;
};

/** Talks to each provider. Its name and links are in `providers` of `@anvil/core`. */
const clients: {
	[Id in ProviderId]: (
		key: string,
		ssh: SshSettings | undefined,
		settings: ProviderSettings[Id],
	) => CloudClient;
} = {
	runpod: (...args) => new RunpodClient(...args),
	baseten: (...args) => new BasetenClient(...args),
};

export function openClouds({
	db,
	spending,
	secrets,
	ssh,
	settings,
}: {
	db: HostDb;
	spending: AnvilSpending;
	secrets: SecretStore;
	ssh?: SshSettings;
	settings: ProviderSettings;
}) {
	const open = <Id extends ProviderId>(id: Id) =>
		new RentedCloud(
			id,
			providers[id].name,
			db,
			spending,
			secrets,
			(key) => clients[id](key, ssh, settings[id]),
			settings[id],
		);
	return Object.fromEntries(providerIds.map((id) => [id, open(id)])) as Record<
		ProviderId,
		RentedCloud
	>;
}
