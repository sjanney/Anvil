import type { RailDestinationId } from "renderer/routes/_authenticated/_dashboard/components/NavigationRail/stores/railPinsStore";
import type { SettingsSection } from "renderer/stores/settings-state";

/**
 * What needs Paradev's hosted service, and so is not offered in Anvil.
 * The app always runs against a local API, so this is a list and not a check at run time.
 */
const DESTINATIONS: ReadonlySet<RailDestinationId> = new Set([
	"automations", // Nothing local starts one.
	"pages", // They need Paradev's storage.
] as const);

const SETTINGS_SECTIONS: ReadonlySet<SettingsSection> = new Set([
	"mobile",
	"billing",
	"cloudUsage",
	"agentUsage",
	"environments",
	"organization",
	"teams",
	"hosts",
	"integrations",
	"apikeys",
	"security",
] as const);

/** Members, invites and new organizations: one person uses a local Anvil. */
export const ORGANIZATIONS_AVAILABLE: boolean = false;

export function isHostedOnlyDestination(id: RailDestinationId): boolean {
	return DESTINATIONS.has(id);
}

export function isHostedOnlySettingsSection(section: SettingsSection): boolean {
	return SETTINGS_SECTIONS.has(section);
}
