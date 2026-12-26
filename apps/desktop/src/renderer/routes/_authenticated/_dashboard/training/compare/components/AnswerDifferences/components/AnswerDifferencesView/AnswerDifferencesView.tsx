import type { AnswerComparison } from "@anvil/core";
import { plural } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { Button } from "@superset/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@superset/ui/toggle-group";
import { cn } from "@superset/ui/utils";
import { useId, useState } from "react";
import { PaneSection } from "../../../../../components/PaneSection";
import { CHOICE, CHOICE_GROUP } from "../../../../../constants";

const PAGE = 20;

export function AnswerDifferencesView({
	comparison: { onlyFirst, onlySecond, bothRight, bothWrong, unmatched },
	firstName,
	secondName,
}: {
	comparison: AnswerComparison;
	firstName: string;
	secondName: string;
}) {
	const { t } = useLingui();
	const { formatNumber } = useFormat();
	const [side, setSide] = useState<"first" | "second">(
		onlySecond.length > 0 ? "second" : "first",
	);
	const labelId = useId();
	const [limit, setLimit] = useState(PAGE);
	const pairs = side === "first" ? onlyFirst : onlySecond;
	const hasPairs = onlyFirst.length + onlySecond.length > 0;
	return (
		<PaneSection title={<Trans>Where the answers differ</Trans>}>
			<div className="space-y-3">
				<p className="text-muted-foreground">
					{[
						t`Both right: ${formatNumber(bothRight)}`,
						t`Both wrong: ${formatNumber(bothWrong)}`,
						...(unmatched > 0
							? [
									t`${plural(unmatched, { one: "# example is in only one evaluation", other: "# examples are in only one evaluation" })}`,
								]
							: []),
					].join(" · ")}
				</p>

				<p id={labelId}>
					{hasPairs ? (
						<Trans>Examples that only one model got right:</Trans>
					) : (
						<Trans>Both models got the same examples right.</Trans>
					)}
				</p>
				{hasPairs && (
					<ToggleGroup
						aria-labelledby={labelId}
						type="single"
						value={side}
						onValueChange={(value) => {
							if (value !== "first" && value !== "second") return;
							setSide(value);
							setLimit(PAGE);
						}}
						className={cn(CHOICE_GROUP, "max-w-full")}
					>
						{(
							[
								["first", firstName, onlyFirst],
								["second", secondName, onlySecond],
							] as const
						).map(([value, name, { length }]) => (
							<ToggleGroupItem
								key={value}
								value={value}
								title={name}
								className={CHOICE}
							>
								<span className="max-w-64 truncate">{name}</span>
								<span className="shrink-0 text-muted-foreground tabular-nums">
									{formatNumber(length)}
								</span>
							</ToggleGroupItem>
						))}
					</ToggleGroup>
				)}
				{pairs.length > 0 && (
					<ul className="divide-y divide-border border-border border-t">
						{pairs.slice(0, limit).map((pair, index) => (
							<li
								// biome-ignore lint/suspicious/noArrayIndexKey: an eval can repeat an example
								key={index}
								className="cursor-text select-text space-y-1.5 py-2.5"
							>
								<p className="line-clamp-4 whitespace-pre-wrap break-words">
									{pair.prompt}
								</p>
								<dl className="grid grid-cols-[minmax(0,14rem)_minmax(0,1fr)] gap-x-4 gap-y-1">
									{[
										{
											key: "expected",
											label: t`Expected`,
											text: pair.expected,
										},
										{ key: "first", label: firstName, text: pair.first },
										{ key: "second", label: secondName, text: pair.second },
									].map(({ key, label, text }) => (
										<div key={key} className="contents">
											<dt
												className="truncate text-muted-foreground"
												title={label}
											>
												{label}
											</dt>
											<dd className="line-clamp-6 whitespace-pre-wrap break-words">
												{text || "—"}
											</dd>
										</div>
									))}
								</dl>
							</li>
						))}
					</ul>
				)}
				{pairs.length > limit && (
					<Button
						type="button"
						size="sm"
						variant="outline"
						onClick={() => setLimit(limit + PAGE)}
					>
						<Trans>Show more</Trans>
					</Button>
				)}
			</div>
		</PaneSection>
	);
}
