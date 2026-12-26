import { Plural, Trans } from "@lingui/react/macro";
import type { ReactNode } from "react";
import { useFormatBytes } from "../../../../hooks/useFormatBytes";

type Reason = "not-code" | "maybe-secret" | "large";

/** Every file that another person would get, and the ones that stay here. */
export function ResultFiles({
	title,
	files,
	leftOut,
	note,
}: {
	title: ReactNode;
	files: { path: string; bytes: number }[];
	leftOut: { path: string; reason: Reason }[];
	/** Between the two lists. */
	note?: ReactNode;
}) {
	const formatBytes = useFormatBytes();
	const reasons: Record<Reason, ReactNode> = {
		"not-code": <Trans>Not code</Trans>,
		"maybe-secret": <Trans>Can hold a key</Trans>,
		large: <Trans>Too large</Trans>,
	};
	return (
		<div className="max-h-72 space-y-4 overflow-y-auto">
			<FileList
				title={title}
				rows={files.map(({ path, bytes }) => ({
					path,
					note: formatBytes(bytes),
				}))}
			/>
			{note}
			{leftOut.length > 0 && (
				<FileList
					title={
						<Plural
							value={leftOut.length}
							one="# file stays out"
							other="# files stay out"
						/>
					}
					rows={leftOut.map(({ path, reason }) => ({
						path,
						note: reasons[reason],
					}))}
				/>
			)}
		</div>
	);
}

function FileList({
	title,
	rows,
}: {
	title: ReactNode;
	rows: { path: string; note: ReactNode }[];
}) {
	return (
		<section>
			<h3 className="mb-1 font-medium text-[13px]">{title}</h3>
			<ul className="text-xs">
				{rows.map(({ path, note }) => (
					<li key={path} className="flex gap-3 py-0.5">
						<span className="min-w-0 flex-1 break-all font-mono">{path}</span>
						<span className="shrink-0 text-muted-foreground tabular-nums">
							{note}
						</span>
					</li>
				))}
			</ul>
		</section>
	);
}
