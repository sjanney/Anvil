import { useSyncExternalStore } from "react";

function subscribe(onChange: () => void) {
	document.addEventListener("visibilitychange", onChange);
	return () => document.removeEventListener("visibilitychange", onChange);
}

/** False while the window is minimized or covered. A window beside another app stays visible. */
export function useDocumentVisible() {
	return useSyncExternalStore(
		subscribe,
		() => document.visibilityState !== "hidden",
	);
}
