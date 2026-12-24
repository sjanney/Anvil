import { useState } from "react";

/** Tells a first load that failed from a refresh that failed and left the last data. */
export function useLoadState(
	query: { data: unknown; error: unknown; isError: boolean },
	key: string,
	isOffline: boolean,
) {
	const [kept, setKept] = useState<{ key: string; error: unknown } | null>(
		null,
	);
	const hasData = query.data !== undefined;
	if (query.error && (kept?.error !== query.error || kept.key !== key))
		setKept({ key, error: query.error });
	else if (hasData && !query.error && kept) setKept(null);
	// A retry without data clears the error, which would blank the screen.
	const loadError = hasData
		? null
		: (query.error ?? (kept?.key === key ? kept.error : null));
	return { loadError, isRetrying: hasData && (query.isError || isOffline) };
}
