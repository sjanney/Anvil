import type { RunStatus } from "@anvil/core";
import { useLingui } from "@lingui/react/macro";

export function useRunStatusLabel() {
	const { t } = useLingui();
	return (status: RunStatus) =>
		({
			queued: t({ message: "Queued", context: "training run status" }),
			running: t({ message: "Running", context: "training run status" }),
			canceling: t({ message: "Stopping", context: "training run status" }),
			succeeded: t({ message: "Completed", context: "training run status" }),
			failed: t({ message: "Failed", context: "training run status" }),
			canceled: t({ message: "Canceled", context: "training run status" }),
			interrupted: t({ message: "Stopped", context: "training run status" }),
		})[status];
}
