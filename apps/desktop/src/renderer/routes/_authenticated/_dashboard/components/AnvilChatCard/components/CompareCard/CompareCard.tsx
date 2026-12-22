import type { CompareCard as CompareCardData } from "@anvil/core";
import { Trans, useLingui } from "@lingui/react/macro";
import { useNavigate } from "@tanstack/react-router";
import { useAnvilRuns } from "../../../../hooks/useAnvilRuns";
import type { ChatCardChrome } from "../../types";
import { ChatCardFrame } from "../ChatCardFrame";
import { ChatCardNotice } from "../ChatCardNotice";
import { CompareCardView } from "./components/CompareCardView";

export function CompareCard({
	card,
	chrome,
}: {
	card: CompareCardData;
	chrome: ChatCardChrome;
}) {
	const { t } = useLingui();
	const navigate = useNavigate();
	const { runs, isLoading } = useAnvilRuns(card.runs);
	if (isLoading || runs.length === 0)
		return (
			<ChatCardFrame
				title={card.title ?? t({ message: "Training runs" })}
				chrome={chrome}
			>
				<ChatCardNotice>
					{!isLoading && <Trans>These runs are not on this machine.</Trans>}
				</ChatCardNotice>
			</ChatCardFrame>
		);
	return (
		<CompareCardView
			card={card}
			chrome={chrome}
			runs={runs}
			onOpen={() =>
				runs.length > 1
					? navigate({
							to: "/training/compare",
							search: { runs: runs.map(({ id }) => id).join(",") },
						})
					: navigate({
							to: "/training/$runId",
							params: { runId: runs[0]?.id ?? "" },
						})
			}
		/>
	);
}
