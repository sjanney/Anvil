import { useFormat } from "@superset/i18n/use-format";
import { scaleBytes } from "../../utils/scaleBytes";

export function useFormatBytes() {
	const { formatNumber } = useFormat();
	return (bytes: number) => {
		const { value, unit } = scaleBytes(bytes);
		return formatNumber(value, {
			style: "unit",
			unit,
			// The short form of "byte" has no plural.
			unitDisplay: unit === "byte" ? "long" : "short",
			maximumSignificantDigits: 3,
		});
	};
}
