import { FEATURE_FLAGS } from "@superset/shared/constants";
import { useFeatureFlagEnabled } from "posthog-js/react";
import { useMemo } from "react";
import { env } from "renderer/env.renderer";
import { useCloudUsageEnabled } from "renderer/hooks/useCloudUsageEnabled";
import { useIsOrganizationAdmin } from "renderer/hooks/useIsOrganizationAdmin";
import { electronTrpc } from "renderer/lib/electron-trpc";
import { getOfferedSections } from "../../utils/settings-search";
import type { SettingsSectionVisibility } from "../../utils/settingsSections";

// ANVIL: these sections need Paradev's hosted service
const HOSTED_ONLY_SECTIONS = new Set([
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
]);
const allowedSections = new Set(
	[...getOfferedSections()].filter(
		(section) => !HOSTED_ONLY_SECTIONS.has(section),
	),
);

export function useSettingsSectionVisibility(): SettingsSectionVisibility {
	const pluginsFlag = useFeatureFlagEnabled(FEATURE_FLAGS.PLUGINS);
	const pluginsEnabled = env.NODE_ENV === "development" || pluginsFlag === true;
	const isAdmin = useIsOrganizationAdmin() === true;
	const { data: platform } = electronTrpc.window.getPlatform.useQuery();
	const isMac = platform === "darwin";
	const cloudUsageEnabled = useCloudUsageEnabled();
	return useMemo(
		() => ({
			isMac,
			isAdmin,
			pluginsEnabled,
			cloudUsageEnabled,
			allowedSections,
		}),
		[isMac, isAdmin, pluginsEnabled, cloudUsageEnabled],
	);
}
