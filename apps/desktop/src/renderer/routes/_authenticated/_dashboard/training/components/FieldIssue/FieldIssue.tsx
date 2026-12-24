import { Plural, Trans } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { FieldError } from "@superset/ui/field";
import type { z } from "zod";

export type Issue = z.core.$ZodIssue;

/** What is wrong with a value, in the user's language and without field names. */
export function FieldIssue({ issue, id }: { issue?: Issue; id?: string }) {
	const { formatNumber } = useFormat();
	if (!issue) return null;
	const field = issue.path[0];
	const message = () => {
		if (issue.code === "too_small") {
			if (issue.origin === "string" || issue.origin === "array")
				return <Trans>Enter a value.</Trans>;
			const least = formatNumber(Number(issue.minimum));
			return issue.inclusive ? (
				<Trans>Enter {least} or more.</Trans>
			) : (
				<Trans>Enter a number greater than {least}.</Trans>
			);
		}
		if (issue.code === "too_big") {
			const most = Number(issue.maximum);
			if (issue.origin === "string")
				return (
					<Plural
						value={most}
						one="Use # character or fewer."
						other="Use # characters or fewer."
					/>
				);
			if (issue.origin === "array")
				return (
					<Plural
						value={most}
						one="Use # item or fewer."
						other="Use # items or fewer."
					/>
				);
			const limit = formatNumber(most);
			return <Trans>Enter {limit} or less.</Trans>;
		}
		if (issue.code === "invalid_type" && issue.expected === "int")
			return <Trans>Enter a whole number.</Trans>;
		if (issue.code === "invalid_type" && issue.expected === "number")
			return <Trans>Enter a number.</Trans>;
		if (issue.code === "invalid_type" && issue.expected === "string")
			return <Trans>Enter text.</Trans>;
		if (issue.code === "invalid_type" && issue.expected === "array")
			return <Trans>Enter a list.</Trans>;
		if (issue.code === "custom" && field === "gpuIds")
			return <Trans>List each GPU only once.</Trans>;
		if (issue.code === "custom" && field === "gpuCount")
			return <Trans>Choose a GPU count or specific GPUs, not both.</Trans>;
		if (issue.code === "unrecognized_keys") {
			const names = issue.keys.join(", ");
			return <Trans>Remove the unknown setting {names}.</Trans>;
		}
		return <Trans>This value is not valid.</Trans>;
	};
	return (
		<FieldError id={id} className="text-xs">
			{message()}
		</FieldError>
	);
}
