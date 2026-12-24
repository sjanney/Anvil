import type { CodingAgentSetupStep } from "renderer/routes/_authenticated/components/CodingAgentSetup";

/** What an agent needs before it can start. Null while that is not known. */
export function missingAgentStep({
	installed,
	signedIn,
}: {
	installed: boolean | undefined;
	signedIn: boolean | null;
}): CodingAgentSetupStep | null {
	if (installed === false) return "install";
	return installed && signedIn === false ? "sign-in" : null;
}
