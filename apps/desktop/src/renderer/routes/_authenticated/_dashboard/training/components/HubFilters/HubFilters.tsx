import { Trans, useLingui } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@superset/ui/select";
import type { HubTask } from "../../hooks/useHubCatalog";
import type { HubSearch } from "../../hooks/useHubSearch";

const SIZE_LIMITS = [2e9, 10e9, 35e9];

/** The type and the size of a model. */
export function HubFilters({
	filters: { task, size, canFit, setTask, setSize },
	triggerClassName,
}: {
	filters: HubSearch["filters"];
	triggerClassName?: string;
}) {
	const { t } = useLingui();
	const { formatNumber } = useFormat();
	return (
		<>
			<Select
				value={task}
				onValueChange={(value: HubTask | "all") => setTask(value)}
			>
				<SelectTrigger aria-label={t`Task`} className={triggerClassName}>
					<SelectValue />
				</SelectTrigger>
				<SelectContent>
					<SelectItem value="all">
						<Trans>All types</Trans>
					</SelectItem>
					<SelectItem value="text-generation">
						<Trans>Text generation</Trans>
					</SelectItem>
					<SelectItem value="image-text-to-text">
						<Trans>Image and text to text</Trans>
					</SelectItem>
					<SelectItem value="feature-extraction">
						<Trans>Feature extraction</Trans>
					</SelectItem>
					<SelectItem value="text-to-image">
						<Trans>Text to image</Trans>
					</SelectItem>
				</SelectContent>
			</Select>
			<Select value={size} onValueChange={setSize}>
				<SelectTrigger aria-label={t`Model size`} className={triggerClassName}>
					<SelectValue />
				</SelectTrigger>
				<SelectContent>
					{canFit && (
						<SelectItem value="fits">
							<Trans>Fits this machine</Trans>
						</SelectItem>
					)}
					<SelectItem value="any">
						<Trans>Any size</Trans>
					</SelectItem>
					{SIZE_LIMITS.map((limit) => (
						<SelectItem key={limit} value={String(limit)}>
							<Trans>
								Up to {formatNumber(limit, { notation: "compact" })}
							</Trans>
						</SelectItem>
					))}
				</SelectContent>
			</Select>
		</>
	);
}
