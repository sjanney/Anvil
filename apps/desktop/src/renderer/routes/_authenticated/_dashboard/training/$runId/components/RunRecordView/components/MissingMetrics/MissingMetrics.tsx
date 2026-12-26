import { Trans } from "@lingui/react/macro";

const EXAMPLE = `import json, os

with open(os.environ["ANVIL_RUN_DIR"] + "/metrics.jsonl", "a") as file:
    file.write(json.dumps({"step": step, "loss": loss}) + "\\n")`;

/** Shows how a script reports metrics when Anvil found none. */
export function MissingMetrics() {
	return (
		<section className="space-y-2.5 rounded-lg border border-border/70 bg-[var(--anvil-surface)] p-3 text-[13px]">
			<div className="space-y-1">
				<h2 className="font-medium">
					<Trans>No metrics found</Trans>
				</h2>
				<p className="max-w-prose text-muted-foreground">
					<Trans>
						Anvil reads Hugging Face Trainer logs, and lines such as "step 10
						loss 0.5". For any other script, write one line for each step:
					</Trans>
				</p>
			</div>
			<pre className="cursor-text select-text overflow-x-auto rounded-lg border border-border bg-background px-3 py-2.5 font-mono text-xs leading-5">
				{EXAMPLE}
			</pre>
		</section>
	);
}
