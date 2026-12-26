import { create } from "zustand";
import { persist } from "zustand/middleware";

const MAX_KEYS = 500;

interface DismissedState {
	/** What the person has seen and does not want to act on. */
	keys: readonly string[];
	dismiss: (key: string) => void;
}

export const useDismissedStore = create<DismissedState>()(
	persist(
		(set) => ({
			keys: [],
			dismiss: (key) =>
				set(({ keys }) => ({
					keys: [...keys.filter((known) => known !== key), key].slice(
						-MAX_KEYS,
					),
				})),
		}),
		{ name: "anvil-dismissed", version: 1 },
	),
);
