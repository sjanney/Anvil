import { Trans } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { LuChevronDown, LuCpu } from "react-icons/lu";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";
import { TrainingAgentConnection } from "./components/TrainingAgentConnection";

export function TrainingSetup({
	onSelect,
	selectedPresetId,
}: {
	selectedPresetId: string | null;
	onSelect: (agent: "claude" | "codex") => void;
}) {
	const { client, activeHostUrl } = useAnvilHost();
	const compute = useQuery({
		queryKey: ["anvil-training", activeHostUrl, "compute"],
		queryFn: () => client?.anvilRuns.compute.query() ?? null,
		enabled: !!client,
		retry: false,
	});
	return (
		<details
			open
			className="group min-w-0 rounded-xl border border-border bg-card px-4 py-3"
		>
			<summary className="flex cursor-pointer list-none items-center gap-2 font-medium text-sm">
				<LuCpu aria-hidden className="size-4 text-muted-foreground" />
				<Trans>Training setup</Trans>
				<LuChevronDown
					aria-hidden
					className="ml-auto size-4 text-muted-foreground group-open:rotate-180"
				/>
			</summary>
			<div className="grid gap-x-5 pt-2">
				<TrainingAgentConnection
					agent="claude"
					selected={selectedPresetId === "claude"}
					onSelect={onSelect}
				/>
				<TrainingAgentConnection
					agent="codex"
					selected={selectedPresetId === "codex"}
					onSelect={onSelect}
				/>
				<div className="flex flex-wrap items-center justify-between gap-2 pt-3 text-sm ">
					<div className="text-muted-foreground">
						{compute.data?.python ?? (
							<>
								<Trans>Python 3</Trans>
								{compute.data?.python === null && (
									<>
										{" "}
										· <Trans>Unavailable</Trans>
									</>
								)}
							</>
						)}
						{compute.data?.gpus[0] ? (
							<> · {compute.data.gpus[0].name}</>
						) : compute.data?.appleGpu ? (
							<> · {compute.data.appleGpu.name}</>
						) : compute.data?.python ? (
							<>
								{" "}
								· <Trans>CPU</Trans>
							</>
						) : null}
					</div>
					<Button
						type="button"
						asChild
						variant="outline"
						size="sm"
						className="rounded-full"
					>
						<Link to="/training/compute">
							<Trans>Compute</Trans>
						</Link>
					</Button>
				</div>
			</div>
		</details>
	);
}
