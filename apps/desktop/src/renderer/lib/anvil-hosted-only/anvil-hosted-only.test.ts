import { expect, test } from "bun:test";
import {
	DEFAULT_RAIL_PINS,
	type RailDestinationId,
} from "renderer/routes/_authenticated/_dashboard/components/NavigationRail/stores/railPinsStore/railPinsStore";
import { getOfferedSections } from "renderer/routes/_authenticated/settings/utils/settings-search";
import {
	isHostedOnlyDestination,
	isHostedOnlySettingsSection,
} from "./anvil-hosted-only";

test("the rail leaves out only what needs the hosted service", () => {
	const ids = Object.keys(DEFAULT_RAIL_PINS) as RailDestinationId[];
	expect(ids.filter(isHostedOnlyDestination).sort()).toEqual([
		"automations",
		"pages",
	]);
});

test("settings keep the local sections and leave out the hosted ones", () => {
	const offered = [...getOfferedSections()].filter(
		(section) => !isHostedOnlySettingsSection(section),
	);
	expect(offered).toContain("keyboard");
	expect(offered).not.toContain("organization");
	expect(offered).not.toContain("billing");
});
