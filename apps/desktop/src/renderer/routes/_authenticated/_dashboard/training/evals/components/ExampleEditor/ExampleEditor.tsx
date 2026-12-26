import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import { Label } from "@superset/ui/label";
import { toast } from "@superset/ui/sonner";
import { Textarea } from "@superset/ui/textarea";
import { type ClipboardEvent, type ReactNode, useRef, useState } from "react";
import { LuFileUp, LuPlus, LuTrash2 } from "react-icons/lu";
import {
	type EvalExample,
	type ParsedExamples,
	parseExamples,
} from "../../../utils/parseExamples";
import { UnusedRows } from "./components/UnusedRows";

const PREVIEW_ROWS = 3;
export const MAX_ROWS = 16;
const MAX_FILE_BYTES = 20 * 1024 * 1024;

export interface LoadedExamples {
	fileName: string | null;
	examples: EvalExample[];
	unused?: ParsedExamples["unused"];
	/** The saved test set that these are, with the version. */
	testSet?: { name: string; version: number; maxTokens: number | null };
}

/** Examples come from a file or a paste, or from rows that the form reads by name. */
export function ExampleEditor({
	rows,
	onRowsChange,
	loaded,
	onLoad,
	onEdit,
	actions,
	values = {},
}: {
	/** What the rows held before, by field name. */
	values?: Record<string, string>;
	rows: string[];
	onRowsChange: (rows: string[]) => void;
	loaded: LoadedExamples | null;
	onLoad: (loaded: LoadedExamples | null) => void;
	/** Turns the loaded examples into rows. */
	onEdit: () => void;
	/** Buttons beside "Open a file". */
	actions?: ReactNode;
}) {
	const { t } = useLingui();
	const file = useRef<HTMLInputElement>(null);
	const [isReading, setIsReading] = useState(false);

	async function open(chosen: File | undefined) {
		if (!chosen) return;
		setIsReading(true);
		const parsed =
			chosen.size > MAX_FILE_BYTES ? null : parseExamples(await chosen.text());
		setIsReading(false);
		if (parsed?.examples.length) onLoad({ fileName: chosen.name, ...parsed });
		else
			toast.error(
				t`No examples found. Use JSON lines with a prompt and an expected answer.`,
			);
	}

	function pasteLines(event: ClipboardEvent) {
		const parsed = parseExamples(event.clipboardData.getData("text"));
		if (!parsed.examples.length) return;
		event.preventDefault();
		onLoad({ fileName: null, ...parsed });
	}

	return (
		<fieldset className="min-w-0 space-y-2">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<legend className="font-medium text-[13px]">
					<Trans>Examples</Trans>
				</legend>
				<input
					ref={file}
					type="file"
					accept=".jsonl,.json,.ndjson"
					aria-label={t`Open a file with examples`}
					className="hidden"
					onChange={(event) => {
						void open(event.target.files?.[0]);
						event.target.value = "";
					}}
				/>
				<div className="flex flex-wrap gap-2">
					{actions}
					<Button
						type="button"
						variant="outline"
						size="xs"
						disabled={isReading}
						onClick={() => file.current?.click()}
					>
						<LuFileUp aria-hidden />
						<Trans>Open a file</Trans>
					</Button>
				</div>
			</div>
			{loaded ? (
				<div className="overflow-hidden rounded-lg border border-border/70 bg-[var(--anvil-surface)]">
					<div className="flex items-center justify-between gap-2 py-1.5 pr-1.5 pl-3 text-[13px]">
						<span className="min-w-0 truncate">
							<Plural
								value={loaded.examples.length}
								one="# example"
								other="# examples"
							/>
							{loaded.fileName && (
								<span className="text-muted-foreground">
									{" "}
									· {loaded.fileName}
								</span>
							)}
							{loaded.testSet && (
								<span className="text-muted-foreground">
									{" "}
									· {loaded.testSet.name} ·{" "}
									<Trans>Version {loaded.testSet.version}</Trans>
								</span>
							)}
						</span>
						<span className="flex shrink-0">
							{loaded.examples.length <= MAX_ROWS && (
								<Button
									type="button"
									variant="ghost"
									size="xs"
									onClick={onEdit}
								>
									<Trans>Edit</Trans>
								</Button>
							)}
							<Button
								type="button"
								variant="ghost"
								size="xs"
								onClick={() => onLoad(null)}
							>
								<Trans>Remove</Trans>
							</Button>
						</span>
					</div>
					{loaded.unused && <UnusedRows {...loaded.unused} />}
					<ul className="divide-y divide-border border-border border-t text-xs">
						{loaded.examples
							.slice(0, PREVIEW_ROWS)
							.map(({ prompt, expected }) => (
								<li
									key={`${prompt}\n${expected}`}
									className="grid grid-cols-2 gap-3 px-3 py-2"
								>
									<span className="line-clamp-2 text-muted-foreground">
										{prompt}
									</span>
									<span className="line-clamp-2 whitespace-pre-wrap">
										{expected}
									</span>
								</li>
							))}
					</ul>
				</div>
			) : (
				<>
					{rows.map((id) => (
						<div
							key={id}
							className="grid items-end gap-2 border-border border-t pt-2 @min-[530px]:grid-cols-[1fr_1fr_auto]"
						>
							<div className="space-y-1">
								<Label
									htmlFor={`eval-prompt-${id}`}
									className="font-normal text-muted-foreground text-xs"
								>
									<Trans>Prompt</Trans>
								</Label>
								<Textarea
									id={`eval-prompt-${id}`}
									className="min-h-0 text-[13px] md:text-[13px]"
									name={`prompt-${id}`}
									defaultValue={values[`prompt-${id}`]}
									rows={2}
									required
									maxLength={4096}
									onPaste={pasteLines}
								/>
							</div>
							<div className="space-y-1">
								<Label
									htmlFor={`eval-expected-${id}`}
									className="font-normal text-muted-foreground text-xs"
								>
									<Trans>Expected answer</Trans>
								</Label>
								<Textarea
									id={`eval-expected-${id}`}
									className="min-h-0 text-[13px] md:text-[13px]"
									name={`expected-${id}`}
									defaultValue={values[`expected-${id}`]}
									rows={2}
									required
									maxLength={4096}
								/>
							</div>
							{rows.length > 1 && (
								<Button
									type="button"
									variant="ghost"
									size="icon-sm"
									aria-label={t`Remove example`}
									className="justify-self-end"
									onClick={() => onRowsChange(rows.filter((row) => row !== id))}
								>
									<LuTrash2 aria-hidden />
								</Button>
							)}
						</div>
					))}
					<div className="flex flex-wrap items-center gap-3">
						<Button
							type="button"
							variant="outline"
							size="xs"
							disabled={rows.length >= MAX_ROWS}
							onClick={() => onRowsChange([...rows, crypto.randomUUID()])}
						>
							<LuPlus aria-hidden />
							<Trans>Add example</Trans>
						</Button>
						<p className="text-muted-foreground text-xs">
							<Trans>
								For many examples, open a file or paste JSON lines into a
								prompt.
							</Trans>
						</p>
					</div>
				</>
			)}
		</fieldset>
	);
}
