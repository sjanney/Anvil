import { useLingui } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import { LightbulbIcon } from "lucide-react";
import { track } from "renderer/lib/analytics";
import { DismissSuggestionsButton } from "../DismissSuggestionsButton";
import type { SamplePrompt, SamplePromptTier } from "./constants";

interface SamplePromptsProps {
	prompts: SamplePrompt[];
	onSelect: (prompt: string) => void;
	onDismiss: () => void;
	canDismiss: boolean;
	tier: SamplePromptTier;
}

export function SamplePrompts({
	prompts,
	onSelect,
	onDismiss,
	canDismiss,
	tier,
}: SamplePromptsProps) {
	const { t } = useLingui();
	return (
		<div className="group relative flex flex-wrap items-start gap-2 pr-7">
			{canDismiss && <DismissSuggestionsButton onDismiss={onDismiss} />}
			{prompts.map((sample) => (
				<Button
					key={sample.id}
					type="button"
					variant="outline"
					size="sm"
					className="h-auto min-h-9 max-w-full whitespace-normal rounded-full bg-background px-3 py-1.5 text-left"
					onClick={() => {
						track("new_workspace_sample_prompt_clicked", {
							prompt_id: sample.id,
							layout: "chips",
							tier,
						});
						onSelect(sample.prompt);
					}}
				>
					<LightbulbIcon className="size-3.5 shrink-0" />
					{t(sample.label)}
				</Button>
			))}
		</div>
	);
}
