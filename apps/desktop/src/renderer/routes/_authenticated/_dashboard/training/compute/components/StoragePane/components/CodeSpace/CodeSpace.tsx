import { Trans } from "@lingui/react/macro";
import { cn } from "@superset/ui/utils";
import { Link } from "@tanstack/react-router";
import { useFormatBytes } from "../../../../../../hooks/useFormatBytes";
import { TABLE_CELL, TABLE_HEAD } from "../../../../../constants";

export interface CodeSpaceProps {
	workspacesBytes: number;
	/** The largest ones first. */
	workspaces: { id: string; name: string; bytes: number }[];
	savedCodeBytes: number;
}

/** The space of code. It is deleted with its workspace or its run, so there is no button here. */
export function CodeSpace({
	workspacesBytes,
	workspaces,
	savedCodeBytes,
}: CodeSpaceProps) {
	const formatBytes = useFormatBytes();
	if (workspaces.length === 0 && savedCodeBytes === 0) return null;
	const workspacesSize = formatBytes(workspacesBytes);
	const codeSize = formatBytes(savedCodeBytes);
	return (
		<section className="space-y-2 text-[13px]">
			<p className="text-muted-foreground">
				<Trans>
					Workspaces also use {workspacesSize}, and the saved code of runs{" "}
					{codeSize}. Delete a workspace or a run to free its space.
				</Trans>
			</p>
			{workspaces.length > 0 && (
				<table className="w-full table-fixed">
					<thead>
						<tr>
							<th scope="col" className={cn(TABLE_HEAD, "text-left")}>
								<Trans>Workspace</Trans>
							</th>
							<th
								scope="col"
								className={cn(TABLE_HEAD, "w-24 pl-4 text-right")}
							>
								<Trans>Size</Trans>
							</th>
						</tr>
					</thead>
					<tbody>
						{workspaces.map(({ id, name, bytes }) => (
							<tr key={id}>
								<th
									scope="row"
									className={cn(TABLE_CELL, "truncate text-left font-normal")}
								>
									<Link
										to="/workspace/$workspaceId"
										params={{ workspaceId: id }}
										title={name}
										className="hover:underline"
									>
										{name}
									</Link>
								</th>
								<td className={cn(TABLE_CELL, "pl-4 text-right tabular-nums")}>
									{formatBytes(bytes)}
								</td>
							</tr>
						))}
					</tbody>
				</table>
			)}
		</section>
	);
}
