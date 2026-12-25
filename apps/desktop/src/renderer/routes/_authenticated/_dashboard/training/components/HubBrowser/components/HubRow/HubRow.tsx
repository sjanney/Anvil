import { Trans } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { Badge } from "@superset/ui/badge";
import { Button } from "@superset/ui/button";
import type { ReactNode } from "react";
import { LuArrowUpRight, LuLock } from "react-icons/lu";
import { ModelIcon } from "../../../../../components/ModelIcon";
import type { HubEntry } from "../../../../hooks/useHubCatalog";
import { licenseLabel, weightBytes } from "../../../../utils/hubModel";

export type HubDownloadStatus =
	| "queued"
	| "downloading"
	| "downloaded"
	| "failed"
	| "offline"
	| "disk-full"
	| "unavailable"
	| "access-required"
	| "canceled";

interface HubRowProps {
	kind: "models" | "datasets";
	entry: HubEntry;
	status?: HubDownloadStatus;
	canDownload?: boolean;
	onDownload?: () => void;
	onPreview?: () => void;
	onSelect?: () => void;
	selectLabel?: ReactNode;
}

export function HubRow({
	kind,
	entry,
	status,
	canDownload = true,
	onDownload,
	onPreview,
	onSelect,
	selectLabel = <Trans>Select</Trans>,
}: HubRowProps) {
	const { formatNumber } = useFormat();
	const { id, parameters, gated } = entry;
	const separator = id.indexOf("/");
	const owner = separator > 0 ? id.slice(0, separator) : null;
	const bytes = weightBytes(entry);
	const license = licenseLabel(entry.license);
	const compact = (value: number) =>
		formatNumber(value, { notation: "compact", maximumFractionDigits: 1 });
	const facts = [
		{
			key: "size",
			label: <Trans context="number of model parameters">Size</Trans>,
			value: parameters ? compact(parameters) : null,
		},
		{
			key: "memory",
			label: <Trans>Memory to load</Trans>,
			value:
				bytes === null
					? null
					: formatNumber(bytes / 1e9, {
							style: "unit",
							unit: "gigabyte",
							maximumSignificantDigits: 2,
						}),
		},
		{ key: "license", label: <Trans>License</Trans>, value: license },
		{
			key: "downloads",
			label: <Trans>Downloads</Trans>,
			value: compact(entry.downloads),
		},
	].filter(({ key }) => kind === "models" || key === "downloads");
	const url = new URL(
		kind === "datasets" ? `/datasets/${id}` : `/${id}`,
		"https://huggingface.co",
	);

	return (
		<li className="flex min-w-0 flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3">
			<div className="flex min-w-0 flex-1 basis-60 items-center gap-3">
				{kind === "models" && <ModelIcon id={id} />}
				<div className="min-w-0">
					<p className="flex min-w-0 items-center gap-2">
						<a
							href={url.toString()}
							target="_blank"
							rel="noreferrer"
							title={id}
							className="group inline-flex min-w-0 items-center gap-1 font-medium text-sm hover:underline"
						>
							<span className="truncate">{id.slice(separator + 1)}</span>
							<LuArrowUpRight
								aria-hidden
								className="size-3.5 shrink-0 text-muted-foreground"
							/>
						</a>
						{gated && (
							<Badge variant="outline" className="shrink-0">
								<LuLock aria-hidden className="size-3" />
								<Trans>Needs approval</Trans>
							</Badge>
						)}
					</p>
					{owner && (
						<p className="truncate text-muted-foreground text-xs">{owner}</p>
					)}
					{status === "unavailable" && (
						<p className="text-muted-foreground text-xs">
							<Trans>
								Model downloads require Python 3 and huggingface_hub.
							</Trans>
						</p>
					)}
					{status === "access-required" && (
						<p className="text-muted-foreground text-xs">
							<Trans>
								Sign in with Hugging Face and request access to this model.
							</Trans>
						</p>
					)}
					{status === "offline" && (
						<p className="text-destructive text-xs">
							<Trans>
								Could not reach Hugging Face. Check your connection, then
								download it again.
							</Trans>
						</p>
					)}
					{status === "disk-full" && (
						<p className="text-destructive text-xs">
							<Trans>
								The disk is full. Free some space, then download it again.
							</Trans>
						</p>
					)}
					{status === "failed" && (
						<p className="text-destructive text-xs">
							<Trans>Download failed</Trans>
						</p>
					)}
				</div>
			</div>
			<dl className="flex min-w-0 flex-wrap gap-x-5 gap-y-2">
				{facts.map(({ key, label, value }) => (
					<div key={key} className="w-24">
						<dt className="text-muted-foreground text-xs">{label}</dt>
						<dd
							className="truncate text-sm tabular-nums"
							title={value ?? undefined}
						>
							{value ?? "—"}
						</dd>
					</div>
				))}
			</dl>
			<div className="ml-auto flex shrink-0 items-center justify-end gap-2 @min-[820px]:w-52">
				{status === "downloaded" ? (
					<Badge variant="success">
						<Trans>Ready</Trans>
					</Badge>
				) : onDownload ? (
					<Button
						type="button"
						variant="ghost"
						size="sm"
						disabled={
							!canDownload || status === "downloading" || status === "queued"
						}
						onClick={onDownload}
					>
						{status === "downloading" ? (
							<Trans>Downloading</Trans>
						) : status === "queued" ? (
							<Trans context="model download">Waiting</Trans>
						) : (
							<Trans>Download</Trans>
						)}
					</Button>
				) : null}
				{onPreview && (
					<Button type="button" variant="ghost" size="sm" onClick={onPreview}>
						<Trans>Preview</Trans>
					</Button>
				)}
				{onSelect && (
					<Button type="button" variant="outline" size="sm" onClick={onSelect}>
						{selectLabel}
					</Button>
				)}
			</div>
		</li>
	);
}
