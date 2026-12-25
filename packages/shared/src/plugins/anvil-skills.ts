import { BUNDLED_SKILLS } from "./bundled-skills.generated";

/**
 * Bundled skills that need Paradev's cloud, account or team. They stay in the
 * bundle for merges, but Anvil gives them to no agent and does not list them.
 */
export const ANVIL_HIDDEN_SKILLS: readonly string[] = [
	"10x",
	"automate",
	"contribute",
	"doctor",
	"environment",
	"feedback",
	"page",
];

/** The bundled skills that agents in Anvil get. */
export const ANVIL_SKILLS = BUNDLED_SKILLS.filter(
	({ name }) => !ANVIL_HIDDEN_SKILLS.includes(name),
);
