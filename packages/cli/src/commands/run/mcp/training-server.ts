import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { localRunClient } from "../local";
import { markOutsideText, OUTSIDE_TEXT_RULE } from "./outside-text";
import { withSuggestions } from "./structured";
import type { RegisterTools } from "./tool-input";
import { registerCodeTools } from "./tools/code";
import { registerEvaluationTools } from "./tools/evaluation";
import { registerExperimentsTools } from "./tools/experiments";
import { registerHubTools } from "./tools/hub";
import { registerLaunchTools } from "./tools/launch";
import { registerMachineTools } from "./tools/machine";
import { registerRecordsTools } from "./tools/records";
import { registerTeamTools } from "./tools/teams";

/** A new tool goes in the file of its feature. Two tools with one name fail at the start. */
const features: RegisterTools[] = [
	registerLaunchTools,
	registerRecordsTools,
	registerExperimentsTools,
	registerEvaluationTools,
	registerHubTools,
	registerCodeTools,
	registerMachineTools,
	registerTeamTools,
];

export function createTrainingServer(
	host: () => ReturnType<typeof localRunClient>,
) {
	const server = markOutsideText(
		withSuggestions(
			new McpServer(
				{ name: "anvil-training", version: "1.0.0" },
				{ instructions: OUTSIDE_TEXT_RULE },
			),
		),
	);
	for (const register of features) register(server, host);
	return server;
}
