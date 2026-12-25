import { Trans, useLingui } from "@lingui/react/macro";
import { Label } from "@superset/ui/label";
import { Switch } from "@superset/ui/switch";
import { useTrainingExplanationsStore } from "renderer/stores/training-explanations";
import { HighlightText } from "../../../../../components/HighlightText";

export function TrainingExplanationsSetting({
	searchQuery,
}: {
	searchQuery: string;
}) {
	const { t } = useLingui();
	const { shown, setShown } = useTrainingExplanationsStore();
	return (
		<div className="flex items-center justify-between gap-4 p-4">
			<div className="space-y-0.5">
				<Label htmlFor="training-explanations" className="text-sm font-medium">
					<HighlightText text={t`Explain training words`} query={searchQuery} />
				</Label>
				<p
					id="training-explanations-description"
					className="text-muted-foreground text-xs"
				>
					<Trans>
						Show a question mark beside words such as learning rate and
						overfitting.
					</Trans>
				</p>
			</div>
			<Switch
				id="training-explanations"
				aria-describedby="training-explanations-description"
				checked={shown}
				onCheckedChange={setShown}
			/>
		</div>
	);
}
