import { Trans } from "@lingui/react/macro";
import { TrainingTemplates } from "../TrainingTemplates";

export function TrainingChatStarter({
	onSelect,
}: {
	onSelect: (prompt: string) => void;
}) {
	return (
		<div className="@container flex min-h-0 flex-1 flex-col overflow-y-auto">
			<div className="anvil-page my-auto grid max-w-3xl gap-4 py-6">
				<h2 className="font-medium text-[clamp(1.375rem,4cqw,2rem)] tracking-tight">
					<Trans>What do you want to train?</Trans>
				</h2>
				<TrainingTemplates onSelect={onSelect} />
			</div>
		</div>
	);
}
