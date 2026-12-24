import { Trans } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import { Spinner } from "@superset/ui/spinner";
import { createFileRoute } from "@tanstack/react-router";
import { AnvilMark } from "renderer/components/AnvilMark";
import { Redirect } from "renderer/components/Redirect";
import { env } from "renderer/env.renderer";
import { useDelayElapsed } from "renderer/hooks/useDelayElapsed";
import { useSessionRecovery } from "renderer/hooks/useSessionRecovery";
import { electronTrpc } from "renderer/lib/electron-trpc";

export const Route = createFileRoute("/sign-in/")({
	component: ReconnectPage,
});

const workspaceRedirect = <Redirect to="/new-workspace" replace />;

const SESSION_PENDING_TIMEOUT_MS = 15_000;

// ANVIL: one local account and no sign-in. The app gets a new session each time
// it starts, so a restart is the way back when the session is gone.
function ReconnectPage() {
	const restart = electronTrpc.settings.restartApp.useMutation();
	const { isPending, isRecovering, session } = useSessionRecovery();
	const isRestoring = isPending || isRecovering;
	const pendingTimedOut = useDelayElapsed(
		isRestoring,
		SESSION_PENDING_TIMEOUT_MS,
	);

	if (env.SKIP_ENV_VALIDATION || session?.user) {
		return workspaceRedirect;
	}

	if (isRestoring && !pendingTimedOut) {
		return (
			<div className="flex h-screen w-screen items-center justify-center bg-background">
				<Spinner className="size-8" />
			</div>
		);
	}

	return (
		<div className="flex h-full w-full flex-col bg-background">
			<div className="drag h-12 w-full shrink-0" />
			<div className="flex flex-1 flex-col items-center justify-center gap-4 px-4 pb-[8vh] text-center">
				<AnvilMark className="size-10" />
				<div>
					<h1 className="text-sm font-medium text-foreground">
						<Trans>Anvil is not connected to your local account</Trans>
					</h1>
					<p className="mt-1 text-sm text-muted-foreground">
						<Trans>Restart Anvil to connect again.</Trans>
					</p>
				</div>
				<Button onClick={() => restart.mutate()} disabled={restart.isPending}>
					<Trans>Restart</Trans>
				</Button>
			</div>
		</div>
	);
}
