import { useRouter } from "@tanstack/react-router";
import { useState } from "react";

/**
 * Names one click on a link to a model, or null without a link. A new click on
 * the same link is new, and Back to the page is not.
 */
export function useModelLink({
	model,
	run,
	checkpoint,
}: {
	model?: string;
	run?: string;
	checkpoint?: string;
}) {
	const router = useRouter();
	// The router moves on before this page closes.
	const [entry] = useState(() => router.state.location.state.__TSR_key);
	return model || run ? [entry, model, run, checkpoint].join("/") : null;
}
