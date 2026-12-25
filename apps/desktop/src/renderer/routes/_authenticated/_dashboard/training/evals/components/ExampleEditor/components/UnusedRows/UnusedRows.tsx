import { Trans } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import {
	MAX_EXAMPLES,
	type ParsedExamples,
} from "../../../../../utils/parseExamples";

/** Says which rows the score leaves out, so it is not taken for the whole file. */
export function UnusedRows({
	overLimit,
	tooLong,
	incomplete,
}: ParsedExamples["unused"]) {
	const { formatNumber } = useFormat();
	if (overLimit + tooLong + incomplete === 0) return null;
	const limit = formatNumber(MAX_EXAMPLES);
	const over = formatNumber(overLimit);
	const long = formatNumber(tooLong);
	const missing = formatNumber(incomplete);
	return (
		<ul className="space-y-0.5 px-3 pb-2 text-xs">
			{overLimit > 0 && (
				<li>
					<Trans>
						Not used, because an eval takes {limit} examples: {over}
					</Trans>
				</li>
			)}
			{tooLong > 0 && (
				<li>
					<Trans>Not used, because the text is too long: {long}</Trans>
				</li>
			)}
			{incomplete > 0 && (
				<li>
					<Trans>
						Not used, because the prompt or the answer is missing: {missing}
					</Trans>
				</li>
			)}
		</ul>
	);
}
