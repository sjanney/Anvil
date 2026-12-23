import { useLingui } from "@lingui/react/macro";
import { PROVIDER_NAMES } from "../../../../utils/providerNames";
import type { Processor } from "../../utils/processors";

export function useProcessorName() {
	const { t } = useLingui();
	return ({ kind, index, name, place }: Processor) => {
		if (place.kind === "provider") return PROVIDER_NAMES[place.provider];
		if (kind === "machine") return name ?? t`Another machine`;
		return kind === "gpu"
			? t({
					message: `GPU ${String(index)}`,
					context: "which GPUs a training run uses",
				})
			: kind === "apple"
				? (name ?? t`GPU`)
				: t`CPU`;
	};
}
