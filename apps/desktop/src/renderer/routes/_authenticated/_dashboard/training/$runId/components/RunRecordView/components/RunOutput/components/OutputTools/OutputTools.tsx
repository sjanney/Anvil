import { Trans, useLingui } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { Button } from "@superset/ui/button";
import { Input } from "@superset/ui/input";
import {
	LuCheck,
	LuChevronDown,
	LuChevronUp,
	LuCopy,
	LuDownload,
} from "react-icons/lu";
import { useCopyToClipboard } from "renderer/hooks/useCopyToClipboard";

interface OutputToolsProps {
	log: string;
	fileName: string;
	query: string;
	/** The match that is shown, from 0. */
	current: number;
	matchCount: number;
	onSearch: (query: string) => void;
	onMove: (to: number) => void;
	/** Only for a run that has one. */
	onShowError?: () => void;
}

export function OutputTools({
	log,
	fileName,
	query,
	current,
	matchCount,
	onSearch,
	onMove,
	onShowError,
}: OutputToolsProps) {
	const { t } = useLingui();
	const { formatNumber } = useFormat();
	const { copyToClipboard, copied } = useCopyToClipboard();
	const step = (by: number) => {
		if (matchCount) onMove((current + by + matchCount) % matchCount);
	};
	const download = () => {
		const url = URL.createObjectURL(new Blob([log], { type: "text/plain" }));
		const link = document.createElement("a");
		link.href = url;
		link.download = fileName;
		link.click();
		URL.revokeObjectURL(url);
	};
	return (
		<div className="flex flex-wrap items-center gap-1">
			<Input
				type="search"
				value={query}
				onChange={({ target }) => onSearch(target.value)}
				onKeyDown={(event) => {
					if (event.key === "Enter") step(event.shiftKey ? -1 : 1);
					if (event.key === "Escape") onSearch("");
				}}
				placeholder={t`Search the output`}
				aria-label={t`Search the output`}
				className="h-7 w-56 text-xs md:text-xs"
			/>
			{query && (
				<>
					<output className="px-1 text-muted-foreground text-xs tabular-nums">
						{matchCount
							? t`${formatNumber(current + 1)} of ${formatNumber(matchCount)}`
							: t`No matches`}
					</output>
					<Button
						variant="ghost"
						size="icon-xs"
						aria-label={t`Previous match`}
						disabled={!matchCount}
						onClick={() => step(-1)}
					>
						<LuChevronUp aria-hidden />
					</Button>
					<Button
						variant="ghost"
						size="icon-xs"
						aria-label={t`Next match`}
						disabled={!matchCount}
						onClick={() => step(1)}
					>
						<LuChevronDown aria-hidden />
					</Button>
				</>
			)}
			<div className="ml-auto flex items-center gap-1">
				{onShowError && (
					<Button variant="ghost" size="xs" onClick={onShowError}>
						<Trans>Show error</Trans>
					</Button>
				)}
				<Button variant="ghost" size="xs" onClick={() => copyToClipboard(log)}>
					{copied ? <LuCheck aria-hidden /> : <LuCopy aria-hidden />}
					{copied ? <Trans>Copied</Trans> : <Trans>Copy log</Trans>}
				</Button>
				<Button variant="ghost" size="xs" onClick={download}>
					<LuDownload aria-hidden />
					<Trans>Download</Trans>
				</Button>
			</div>
		</div>
	);
}
