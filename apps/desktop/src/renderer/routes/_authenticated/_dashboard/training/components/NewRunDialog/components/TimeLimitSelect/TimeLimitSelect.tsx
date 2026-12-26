import { Trans } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { Label } from "@superset/ui/label";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@superset/ui/select";

const CHOICES = [30, 60, 120, 240, 480, 720, 1440];
const HOST = "host";

export function TimeLimitSelect({
	value,
	hostMinutes,
	disabled,
	onChange,
}: {
	/** Null keeps the longest run that the host allows. */
	value: number | null;
	hostMinutes: number | undefined;
	disabled?: boolean;
	onChange: (minutes: number | null) => void;
}) {
	const { formatNumber } = useFormat();
	const duration = (minutes: number) =>
		formatNumber(minutes < 60 ? minutes : minutes / 60, {
			style: "unit",
			unit: minutes < 60 ? "minute" : "hour",
			unitDisplay: "long",
			maximumFractionDigits: 1,
		});
	const longest = hostMinutes ? duration(hostMinutes) : null;
	const choices = [...new Set(value === null ? CHOICES : [...CHOICES, value])]
		.toSorted((a, b) => a - b)
		.filter((minutes) => !hostMinutes || minutes <= hostMinutes);
	return (
		<div className="space-y-2">
			<Label htmlFor="anvil-time-limit">
				<Trans>Time limit</Trans>
			</Label>
			<Select
				value={value === null ? HOST : String(value)}
				disabled={disabled}
				onValueChange={(next) => onChange(next === HOST ? null : Number(next))}
			>
				<SelectTrigger id="anvil-time-limit" className="w-full">
					<SelectValue />
				</SelectTrigger>
				<SelectContent>
					<SelectItem value={HOST}>
						{longest ? (
							<Trans>Longest allowed ({longest})</Trans>
						) : (
							<Trans>Longest allowed</Trans>
						)}
					</SelectItem>
					{choices.map((minutes) => (
						<SelectItem key={minutes} value={String(minutes)}>
							{duration(minutes)}
						</SelectItem>
					))}
				</SelectContent>
			</Select>
		</div>
	);
}
