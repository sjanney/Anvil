import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { parsePatchFiles } from "@pierre/diffs";
import { CodeView } from "@pierre/diffs/react";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@superset/ui/select";
import { Skeleton } from "@superset/ui/skeleton";
import { useMemo } from "react";
import { DiffStatText } from "renderer/routes/_authenticated/_dashboard/components/DiffStatText";
import { buildContentKey } from "renderer/routes/_authenticated/_dashboard/utils/buildContentKey";
import { useDiffCardCodeViewTheme } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/hooks/usePaneRegistry/components/DiffPane/hooks/useDiffCodeViewTheme";
import { DiffFileHeaderName } from "renderer/screens/main/components/DiffFileHeaderName";
import {
	SavedFiles,
	type SavedFilesData,
} from "../../../../../components/SavedFiles";
import { useElementWidth } from "../../../../../hooks/useElementWidth";
import type { RunRecord, TrainingRunRow } from "../../../../../types";
import { type Setup, setupChanges } from "../../utils/setupChanges";
import { SetupChanges } from "./components/SetupChanges";

/** Below this width, two columns of code are too narrow to read. */
const MIN_SPLIT_WIDTH = 900;

export function RunCodeView({
	run,
	options,
	baseline,
	savedFiles,
	patch,
	error,
	onChooseBaseline,
}: {
	run: RunRecord;
	options: readonly TrainingRunRow[];
	baseline: (TrainingRunRow & Setup) | undefined;
	savedFiles?: SavedFilesData;
	/** Undefined while it loads, null when it is too large to show. */
	patch: string | null | undefined;
	error: string | null;
	onChooseBaseline: (id: string) => void;
}) {
	const { t } = useLingui();
	const { options: codeOptions, style } = useDiffCardCodeViewTheme();
	const { ref, width } = useElementWidth<HTMLDivElement>();
	const files = useMemo(
		() =>
			patch?.trim()
				? parsePatchFiles(patch, undefined, false)
						.flatMap((parsed) => parsed.files)
						.map((file, index) => ({
							id: `${index}:${file.name}`,
							type: "diff" as const,
							fileDiff: {
								...file,
								cacheKey: buildContentKey(file.name, JSON.stringify(file)),
							},
						}))
				: [],
		[patch],
	);
	const names = new Map(files.map(({ id, fileDiff }) => [id, fileDiff.name]));
	const hunks = files.flatMap(({ fileDiff }) => fileDiff.hunks);
	const sum = (key: "additionLines" | "deletionLines") =>
		hunks.reduce((total, hunk) => total + hunk[key], 0);

	if (!run.provenance?.snapshot || !baseline)
		return (
			<div
				ref={ref}
				className="space-y-3 px-4 pt-2 text-[13px] text-muted-foreground"
			>
				{run.provenance?.snapshot ? (
					<Trans>
						This is the first run with saved code in this project. Later runs
						show what changed since an earlier run.
					</Trans>
				) : (
					<Trans>
						Anvil has no saved code for this run. It saves the code of each run
						in a Git project.
					</Trans>
				)}
				{savedFiles && <SavedFiles {...savedFiles} />}
			</div>
		);

	const changes = setupChanges(baseline, run);
	const fileCount = files.length;
	return (
		<div ref={ref} className="flex min-h-0 flex-1 flex-col">
			<div className="shrink-0 space-y-3 px-4 pt-2 pb-4">
				<div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
					<h2 className="font-semibold text-[15px]">
						{patch === undefined ? (
							error ? (
								<Trans>The code cannot be compared</Trans>
							) : (
								<Trans>Comparing the code</Trans>
							)
						) : patch === null ? (
							<Trans>The code changed too much to show here</Trans>
						) : fileCount > 0 ? (
							<Plural
								value={fileCount}
								one="# file changed"
								other="# files changed"
							/>
						) : changes.length > 0 ? (
							<Trans>Same code, different setup</Trans>
						) : (
							<Trans>Nothing changed</Trans>
						)}
					</h2>
					{fileCount > 0 && (
						<span className="font-mono text-xs tabular-nums">
							<DiffStatText
								additions={sum("additionLines")}
								deletions={sum("deletionLines")}
							/>
						</span>
					)}
					<div className="ml-auto flex min-w-0 items-center gap-2 text-[13px] text-muted-foreground">
						<Trans context="compared with an earlier run">since</Trans>
						<Select value={baseline.id} onValueChange={onChooseBaseline}>
							<SelectTrigger
								size="sm"
								aria-label={t`Run to compare the code with`}
								className="min-w-0 max-w-72 text-[13px] text-foreground"
							>
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								{options.map(({ id, spec }) => (
									<SelectItem key={id} value={id} className="text-[13px]">
										{spec.name}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					</div>
				</div>
				{error && <p className="text-[13px] text-muted-foreground">{error}</p>}
				{changes.length > 0 && <SetupChanges changes={changes} />}
				{savedFiles && <SavedFiles {...savedFiles} />}
			</div>
			{patch === undefined && !error && (
				<div className="space-y-2 px-4">
					<Skeleton className="h-5 w-1/3" />
					<Skeleton className="h-32 w-full" />
				</div>
			)}
			{fileCount > 0 && (
				<CodeView
					className="ph-no-capture min-h-0 flex-1 overflow-y-auto overflow-x-clip overscroll-contain [overflow-anchor:none]"
					style={style}
					items={files}
					options={
						width !== null && width < MIN_SPLIT_WIDTH
							? { ...codeOptions, diffStyle: "unified" }
							: codeOptions
					}
					renderHeaderFilenameSuffix={({ id }) => (
						<DiffFileHeaderName path={names.get(id) ?? ""} />
					)}
				/>
			)}
		</div>
	);
}
