import { useLingui } from "@lingui/react/macro";
import { SpinningIcon } from "@superset/ui/atoms/SpinningIcon";
import { LuCircleCheck, LuCircleDashed, LuLoaderCircle } from "react-icons/lu";
import type { HubDownloadStatus } from "../../../components/HubBrowser";

/** Shows which models of a list are on this machine. */
export function DownloadMark({ status }: { status?: HubDownloadStatus }) {
	const { t } = useLingui();
	if (status === "downloading")
		return (
			<SpinningIcon
				icon={LuLoaderCircle}
				aria-label={t`Downloading`}
				className="size-3.5 animate-spin text-[var(--anvil-ink-blue)] motion-reduce:animate-none"
			/>
		);
	if (status === "queued")
		return (
			<LuCircleDashed
				role="img"
				aria-label={t({ message: "Waiting", context: "model download" })}
				className="size-3.5 text-muted-foreground"
			/>
		);
	return status === "downloaded" ? (
		<LuCircleCheck
			role="img"
			aria-label={t`On this machine`}
			className="size-3.5 text-muted-foreground"
		/>
	) : null;
}
