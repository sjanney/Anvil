import { useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect } from "react";
import {
	clearDrafts,
	setDraft,
} from "renderer/routes/_authenticated/_dashboard/training/hooks/useDraftState";
import { useDesktopNoticeDismissalsStore } from "renderer/stores/desktop-notice-dismissals";
import { TourCard } from "./components/TourCard";
import { useTourSteps } from "./hooks/useTourSteps";
import { useAnvilTourStore } from "./stores/anvilTourStore";
import { isNewAccount } from "./utils/isNewAccount";

const SEEN = "anvil-tour";

/** Shows a new person the main pages. It opens once, and again from the Help menu. */
export function AnvilTour({
	onboardedAt,
}: {
	onboardedAt: Date | string | null | undefined;
}) {
	const navigate = useNavigate();
	const { step, open, goTo, close } = useAnvilTourStore();
	const isSettings = useRouterState({
		select: (state) => state.location.pathname.startsWith("/settings"),
	});
	const steps = useTourSteps();
	const shown = step === null ? undefined : steps[step];
	const to = shown?.to;

	useEffect(() => {
		const seen = useDesktopNoticeDismissalsStore.getState();
		if (seen.isDismissed(SEEN) || !isNewAccount(onboardedAt, Date.now()))
			return;
		seen.dismiss(SEEN);
		open();
	}, [onboardedAt, open]);

	// biome-ignore lint/correctness/useExhaustiveDependencies: two steps can show the same page.
	useEffect(() => {
		if (to) void navigate({ to });
	}, [step, to, navigate]);

	if (step === null || !shown || isSettings) return null;
	return (
		<TourCard
			title={shown.title}
			text={shown.text}
			step={step}
			count={steps.length}
			onStep={goTo}
			onClose={close}
			onStartFirstRun={() => {
				clearDrafts("newRun.advanced");
				setDraft("newRun.recipe", "tiny-text");
				close();
				void navigate({ to: "/training", search: { newRun: true } });
			}}
		/>
	);
}
