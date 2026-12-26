import { Plural, Trans } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { Button } from "@superset/ui/button";
import { Checkbox } from "@superset/ui/checkbox";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@superset/ui/dialog";
import { Label } from "@superset/ui/label";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@superset/ui/select";
import { Skeleton } from "@superset/ui/skeleton";
import { type ReactNode, useState } from "react";
import { useFormatBytes } from "../../../../../../../hooks/useFormatBytes";
import { metricFormat, metricLabel } from "../../../../../../utils/runMetrics";

export interface OpenedResult {
	name: string;
	recordedStatus: string;
	metrics: Record<string, number> | null;
	command: string;
	args: string[];
	files: { path: string; bytes: number; text: string | null }[];
	ignored: string[];
	missing: string[];
	changedData: string[];
	hasRemovedKey: boolean;
	gpus: number;
	localGpus: number;
	packages: { name: string; was: string | null; now: string | null }[] | null;
}

/** Shows the code and the command of another person, before anything runs. */
export function OpenResultDialog({
	folder,
	projects,
	projectId,
	onProject,
	result,
	error,
	isStarting,
	onRefresh,
	onStart,
	onClose,
}: {
	folder: string;
	projects: { id: string; name: string }[];
	projectId: string | undefined;
	onProject: (id: string) => void;
	/** Undefined while it loads. */
	result: OpenedResult | undefined;
	error: string | null;
	isStarting: boolean;
	/** Reads the folder and the project again. */
	onRefresh: () => void;
	onStart: () => void;
	onClose: () => void;
}) {
	const { formatNumber } = useFormat();
	const [hasRead, setHasRead] = useState(false);
	const canRun =
		!!result && result.missing.length === 0 && !result.hasRemovedKey;
	const metrics = Object.entries(result?.metrics ?? {});
	return (
		<Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
			<DialogContent className="sm:max-w-2xl">
				<DialogHeader>
					<DialogTitle>
						<Trans>Open result</Trans>
					</DialogTitle>
					<DialogDescription className="break-all">
						{result?.name ?? folder}
					</DialogDescription>
				</DialogHeader>
				{!projectId && (
					<p className="text-[13px] text-muted-foreground">
						<Trans>
							Add a project first. Anvil uses its data and its Python.
						</Trans>
					</p>
				)}
				{error && (
					<p role="alert" className="text-[13px] text-destructive">
						{error}
					</p>
				)}
				{projectId && !result && !error && <Skeleton className="h-48 w-full" />}
				{projects.length > 1 && (
					<div className="flex items-center gap-3">
						<Label htmlFor="anvil-result-project">
							<Trans>Project</Trans>
						</Label>
						<Select value={projectId} onValueChange={onProject}>
							<SelectTrigger id="anvil-result-project" size="sm">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								{projects.map(({ id, name }) => (
									<SelectItem key={id} value={id}>
										{name}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					</div>
				)}
				{result && (
					<div className="max-h-[55vh] min-w-0 space-y-4 overflow-y-auto text-[13px]">
						{metrics.length > 0 && (
							<Section title={<Trans>Shared result</Trans>}>
								<dl className="space-y-0.5">
									{metrics.map(([key, value]) => (
										<div key={key} className="flex gap-3">
											<dt className="min-w-0 flex-1 truncate text-muted-foreground">
												{metricLabel(key)}
											</dt>
											<dd className="tabular-nums">
												{formatNumber(value, metricFormat(key, value))}
											</dd>
										</div>
									))}
								</dl>
							</Section>
						)}
						<Differences result={result} />
						<Section title={<Trans>Command</Trans>}>
							<Code text={[result.command, ...result.args].join("\n")} />
						</Section>
						<Section title={<Trans>Code</Trans>}>
							<Files files={result.files} />
						</Section>
					</div>
				)}
				{canRun && (
					<div className="space-y-2 text-[13px]">
						<p className="text-muted-foreground">
							<Trans>
								The command and the code come from another person. They can do
								everything on this computer that you can do. Read them first.
							</Trans>
						</p>
						<Label className="flex items-center gap-2 font-normal">
							<Checkbox
								checked={hasRead}
								onCheckedChange={(checked) => setHasRead(checked === true)}
							/>
							<Trans>I read the command and the code</Trans>
						</Label>
					</div>
				)}
				<DialogFooter>
					<Button type="button" variant="outline" onClick={onClose}>
						<Trans>Cancel</Trans>
					</Button>
					{(error || (result && !canRun)) && (
						<Button type="button" variant="outline" onClick={onRefresh}>
							<Trans>Check again</Trans>
						</Button>
					)}
					<Button
						type="button"
						disabled={!canRun || !hasRead || isStarting}
						onClick={onStart}
					>
						<Trans>Start run</Trans>
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}

/** What can make the new score different, or stop the run. */
function Differences({ result }: { result: OpenedResult }) {
	const missing = result.missing.join(", ");
	const changed = result.changedData.join(", ");
	const ignored = result.ignored.join(", ");
	const { gpus, localGpus } = result;
	// Packages that are only on this computer change nothing.
	const packages = (result.packages ?? []).filter(({ was }) => was !== null);
	return (
		<div className="space-y-1.5 break-words empty:hidden">
			{missing && (
				<p className="text-destructive">
					<Trans>Put these files in the project first: {missing}</Trans>
				</p>
			)}
			{result.hasRemovedKey && (
				<p className="text-destructive">
					<Trans>
						The command had a key, which Anvil took out. Run it yourself with
						your own key.
					</Trans>
				</p>
			)}
			{result.recordedStatus !== "succeeded" && (
				<p>
					<Trans>The shared run did not finish normally.</Trans>
				</p>
			)}
			{changed && (
				<p>
					<Trans>This data is different from the shared run: {changed}</Trans>
				</p>
			)}
			{gpus !== localGpus && (
				<p>
					<Trans>
						GPUs in the shared run: {gpus}. On this computer: {localGpus}.
					</Trans>
				</p>
			)}
			{packages.length > 0 && (
				<details>
					<summary>
						<Plural
							value={packages.length}
							one="# Python package is different here"
							other="# Python packages are different here"
						/>
					</summary>
					<ul className="mt-1 max-h-40 overflow-y-auto pl-4 font-mono text-xs">
						{packages.map(({ name, was, now }) => (
							<li key={name}>
								{name} {was} → {now ?? "—"}
							</li>
						))}
					</ul>
				</details>
			)}
			{ignored && (
				<p>
					<Trans>Anvil does not use these files of the folder: {ignored}</Trans>
				</p>
			)}
		</div>
	);
}

function Files({ files }: { files: OpenedResult["files"] }) {
	const formatBytes = useFormatBytes();
	if (files.length === 0)
		return (
			<p className="text-muted-foreground">
				<Trans>The folder has no code.</Trans>
			</p>
		);
	return (
		<ul className="space-y-1">
			{files.map(({ path, bytes, text }) => (
				<li key={path}>
					<details>
						<summary className="break-all font-mono text-xs">
							{path}{" "}
							<span className="text-muted-foreground">
								{formatBytes(bytes)}
							</span>
						</summary>
						{text === null ? (
							<p className="mt-1 text-muted-foreground">
								<Trans>Too large to show. Read this file in the folder.</Trans>
							</p>
						) : (
							<Code text={text} />
						)}
					</details>
				</li>
			))}
		</ul>
	);
}

function Section({
	title,
	children,
}: {
	title: ReactNode;
	children: ReactNode;
}) {
	return (
		<section>
			<h3 className="mb-1 font-medium">{title}</h3>
			{children}
		</section>
	);
}

function Code({ text }: { text: string }) {
	return (
		<pre className="mt-1 max-h-60 select-text overflow-auto rounded-md bg-muted p-2 font-mono text-xs">
			{text}
		</pre>
	);
}
