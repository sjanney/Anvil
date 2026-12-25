import { CLIError } from "@superset/cli-framework";

export const ANVIL_RELEASES_URL = "https://github.com/sjanney/Anvil/releases";

/**
 * These commands download Paradev's builds, and Anvil publishes no CLI of its own.
 * They stay in place, unchanged, so that merges from Paradev are simple.
 */
const UNAVAILABLE = {
	update: [
		"The Anvil CLI is part of the Anvil app and updates with it.",
		`Get the newest app: ${ANVIL_RELEASES_URL}`,
	],
	"hosts add": [
		"Anvil cannot set up another machine as a host.",
		"To train on a machine that you reach over SSH, open Compute in Anvil and add it there. It needs no install.",
	],
} as const;

export function refuseInAnvil(name: keyof typeof UNAVAILABLE): void {
	const [message, suggestion] = UNAVAILABLE[name];
	throw new CLIError(message, suggestion);
}
