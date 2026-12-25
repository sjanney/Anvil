import { type SetStateAction, useState } from "react";
import { create } from "zustand";

/**
 * What a person typed into a form that has not started a run yet. In memory
 * only: examples can be megabytes, which localStorage must not hold.
 */
const useDrafts = create<Record<string, unknown>>(() => ({}));

/** `useState` that outlives the page. Without a key, it is plain `useState`. */
export function useDraftState<T>(key: string | null, initial: T) {
	const [local, setLocal] = useState(initial);
	const saved = useDrafts((drafts) =>
		key !== null && key in drafts ? (drafts[key] as T) : initial,
	);
	if (key === null) return [local, setLocal] as const;
	const setSaved = (next: SetStateAction<T>) =>
		useDrafts.setState((drafts) => {
			const previous = key in drafts ? (drafts[key] as T) : initial;
			return {
				[key]:
					typeof next === "function"
						? (next as (value: T) => T)(previous)
						: next,
			};
		});
	return [saved, setSaved] as const;
}

/** Changes some fields of a saved object, as a link to a form does. */
export function patchDraft<T extends object>(
	key: string,
	initial: T,
	patch: Partial<T>,
) {
	useDrafts.setState((drafts) => ({
		[key]: { ...((drafts[key] as T | undefined) ?? initial), ...patch },
	}));
}

/** Fills one field, as a link to a form does. */
export function setDraft(key: string, value: unknown) {
	useDrafts.setState({ [key]: value });
}

export function clearDrafts(prefix: string) {
	useDrafts.setState(
		(drafts) =>
			Object.fromEntries(
				Object.entries(drafts).filter(([key]) => !key.startsWith(prefix)),
			),
		true,
	);
}
