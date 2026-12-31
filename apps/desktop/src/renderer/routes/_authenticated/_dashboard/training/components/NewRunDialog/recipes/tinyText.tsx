import { tinyTextModelSpec } from "@anvil/core";
import { msg } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { i18n } from "@superset/i18n";
import { defineForm } from "./recipeForm";

/** A starter for people. The host sees a project script. */
export const tinyTextForm = defineForm({
	name: <Trans>Tiny text model</Trans>,
	empty: {},
	needsPython: true,
	Fields: () => (
		<p className="text-muted-foreground text-sm sm:col-span-2">
			<Trans>Train a character model on sample text using Python 3.</Trans>
		</p>
	),
	suggestName: () => i18n._(msg({ message: "Tiny text model" })),
	toRun: (_, { isRemote, python }) => {
		// Another machine does not have the Python path of this one.
		const interpreter = isRemote ? undefined : python;
		const { command, args } = tinyTextModelSpec("Tiny text model", interpreter);
		return { recipe: "project-script", command, args, gpuIds: [] };
	},
});
