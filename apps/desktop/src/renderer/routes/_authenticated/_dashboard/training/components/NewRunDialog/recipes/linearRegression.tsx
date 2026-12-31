import { msg } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { i18n } from "@superset/i18n";
import { defineForm } from "./recipeForm";

export const linearRegressionForm = defineForm({
	name: <Trans>Linear regression</Trans>,
	empty: {},
	needsPython: true,
	Fields: () => (
		<p className="text-muted-foreground text-sm sm:col-span-2">
			<Trans>
				Run a small CPU training job on synthetic data using Python 3.
			</Trans>
		</p>
	),
	suggestName: () => i18n._(msg({ message: "Linear regression" })),
	toRun: () => ({ recipe: "linear-regression" }),
	fromRun: () => ({}),
});
