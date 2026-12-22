import { Trans } from "@lingui/react/macro";
import type { TrainingRecipe } from "../GuidedRunFields";

export function RecipeName({ recipe }: { recipe: TrainingRecipe }) {
	if (recipe === "lora") return <Trans>Fine-tune a language model</Trans>;
	if (recipe === "project-script") return <Trans>Run a project script</Trans>;
	if (recipe === "tiny-text") return <Trans>Tiny text model</Trans>;
	return <Trans>Linear regression</Trans>;
}
