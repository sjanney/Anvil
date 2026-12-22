import { Trans, useLingui } from "@lingui/react/macro";
import { Label } from "@superset/ui/label";
import { Switch } from "@superset/ui/switch";
import { useNavigate } from "@tanstack/react-router";
import { DEMO_WORKSPACE_ID } from "renderer/lib/anvil-demo/fixtures";
import { useAnvilDemoStore } from "renderer/lib/anvil-demo/store";
import { HighlightText } from "../../../../../components/HighlightText";

export function DemoModeSetting({ searchQuery }: { searchQuery: string }) {
	const { t } = useLingui();
	const navigate = useNavigate();
	const enabled = useAnvilDemoStore((state) => state.demo !== null);
	return (
		<div className="flex items-center justify-between gap-4 p-4">
			<div className="space-y-0.5">
				<Label htmlFor="anvil-demo-mode" className="text-sm font-medium">
					<HighlightText text={t`Demo mode`} query={searchQuery} />
				</Label>
				<p
					id="anvil-demo-mode-description"
					className="text-muted-foreground text-xs"
				>
					<Trans>Show sample performance data in Anvil.</Trans>
				</p>
			</div>
			<Switch
				id="anvil-demo-mode"
				aria-describedby="anvil-demo-mode-description"
				checked={enabled}
				onCheckedChange={(checked) => {
					const { enable, disable } = useAnvilDemoStore.getState();
					if (checked) {
						enable();
						void navigate({
							to: "/workspace/$workspaceId",
							params: { workspaceId: DEMO_WORKSPACE_ID },
						});
					} else {
						disable();
					}
				}}
			/>
		</div>
	);
}
