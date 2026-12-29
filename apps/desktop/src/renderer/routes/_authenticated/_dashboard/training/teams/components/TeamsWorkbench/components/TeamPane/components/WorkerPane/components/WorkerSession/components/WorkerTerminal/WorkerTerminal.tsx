import { Trans } from "@lingui/react/macro";
import "@xterm/xterm/css/xterm.css";
import { useEffect, useRef } from "react";
import { useTerminalAppearance } from "renderer/hooks/useTerminalAppearance";
import { terminalQueryColors } from "renderer/lib/terminal/terminal-query-colors";
import { terminalRuntimeRegistry } from "renderer/lib/terminal/terminal-runtime-registry";
import { TerminalNarrowedBanner } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/hooks/usePaneRegistry/components/TerminalPane/components/TerminalNarrowedBanner";
import { useTerminalSessionEnd } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/hooks/usePaneRegistry/components/TerminalPane/hooks/useTerminalSessionEnd";
import { useWorkspaceWsUrl } from "renderer/routes/_authenticated/_dashboard/workspace/providers/WorkspaceTrpcProvider/WorkspaceTrpcProvider";
import { useTheme } from "renderer/stores/theme";
import { resolveTerminalThemeType } from "renderer/stores/theme/utils";

/** The terminal of a worker, for reading and answering. The workspace has the full one. */
export function WorkerTerminal({
	workspaceId,
	terminalId,
}: {
	workspaceId: string;
	terminalId: string;
}) {
	// The workspace can show the same terminal, so this view has its own ID.
	const instanceId = `team:${terminalId}`;
	const container = useRef<HTMLDivElement | null>(null);
	const appearance = useTerminalAppearance();
	const baseUrl = useWorkspaceWsUrl(`/terminal/${terminalId}`);
	const url = new URL(baseUrl);
	url.searchParams.set("workspaceId", workspaceId);
	url.searchParams.set(
		"themeType",
		resolveTerminalThemeType({ activeThemeType: useTheme()?.type }),
	);
	url.searchParams.set(
		"colors",
		JSON.stringify(terminalQueryColors(appearance.theme)),
	);
	const latest = useRef({ appearance, url: url.toString() });
	latest.current = { appearance, url: url.toString() };
	const { ended } = useTerminalSessionEnd(terminalId, instanceId);

	useEffect(() => {
		if (!container.current) return;
		terminalRuntimeRegistry.mount(
			terminalId,
			container.current,
			latest.current.appearance,
			instanceId,
		);
		terminalRuntimeRegistry.connect(terminalId, latest.current.url, instanceId);
		return () => terminalRuntimeRegistry.detach(terminalId, instanceId);
	}, [terminalId, instanceId]);

	// biome-ignore lint/correctness/useExhaustiveDependencies: a theme change must not reconnect
	useEffect(() => {
		terminalRuntimeRegistry.reconnect(
			terminalId,
			latest.current.url,
			instanceId,
		);
	}, [terminalId, instanceId, baseUrl]);

	useEffect(() => {
		terminalRuntimeRegistry.updateAppearance(
			terminalId,
			appearance,
			instanceId,
		);
	}, [terminalId, instanceId, appearance]);

	return (
		<div className="flex h-full w-full flex-col p-2">
			<TerminalNarrowedBanner
				terminalId={terminalId}
				terminalInstanceId={instanceId}
			/>
			<div
				ref={container}
				className="ph-no-capture min-h-0 w-full flex-1 overflow-hidden"
				style={{ backgroundColor: appearance.background }}
			/>
			{ended && (
				<p className="shrink-0 pt-2 text-muted-foreground text-xs">
					<Trans>Session ended</Trans>
				</p>
			)}
		</div>
	);
}
