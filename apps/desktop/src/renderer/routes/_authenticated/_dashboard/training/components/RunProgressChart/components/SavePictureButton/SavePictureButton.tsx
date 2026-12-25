import { useLingui } from "@lingui/react/macro";
import { errorMessage } from "@superset/i18n/errors";
import { Button } from "@superset/ui/button";
import { toast } from "@superset/ui/sonner";
import { LuImageDown } from "react-icons/lu";
import { chartPicture } from "../../utils/chartPicture";

/** Saves the chart as it looks now, with its settings and theme. */
export function SavePictureButton({
	title,
	legend,
	findChart,
}: {
	title: string;
	legend: { name: string; color: string; dash?: string }[];
	findChart: () => SVGSVGElement | null | undefined;
}) {
	const { t } = useLingui();
	const save = async () => {
		const chart = findChart();
		if (!chart) return;
		const page = getComputedStyle(document.body);
		const blob = await chartPicture(chart, {
			title,
			legend,
			background: page.backgroundColor,
			color: page.color,
		});
		const link = document.createElement("a");
		link.href = URL.createObjectURL(blob);
		link.download = `${title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-")}.png`;
		link.click();
		URL.revokeObjectURL(link.href);
	};
	return (
		<Button
			type="button"
			size="icon-sm"
			variant="ghost"
			aria-label={t`Save chart as picture`}
			title={t`Save chart as picture`}
			onClick={() => save().catch((error) => toast.error(errorMessage(error)))}
		>
			<LuImageDown aria-hidden />
		</Button>
	);
}
