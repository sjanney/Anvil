import { useLingui } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { ToggleGroup, ToggleGroupItem } from "@superset/ui/toggle-group";
import { CHOICE, CHOICE_GROUP } from "../../../constants";

export const RANGES = [10, 120] as const;
export type Range = (typeof RANGES)[number];

/** How far back the charts go, in minutes. */
export function RangeToggle({
	value,
	onChange,
}: {
	value: Range;
	onChange: (range: Range) => void;
}) {
	const { t } = useLingui();
	const { formatNumber } = useFormat();
	return (
		<ToggleGroup
			type="single"
			aria-label={t`Time shown in the charts`}
			value={String(value)}
			onValueChange={(next) => {
				const range = RANGES.find((minutes) => String(minutes) === next);
				if (range) onChange(range);
			}}
			className={CHOICE_GROUP}
		>
			{RANGES.map((minutes) => (
				<ToggleGroupItem
					key={minutes}
					value={String(minutes)}
					className={CHOICE}
				>
					{minutes < 60
						? formatNumber(minutes, { style: "unit", unit: "minute" })
						: formatNumber(minutes / 60, {
								style: "unit",
								unit: "hour",
								unitDisplay: "long",
							})}
				</ToggleGroupItem>
			))}
		</ToggleGroup>
	);
}
