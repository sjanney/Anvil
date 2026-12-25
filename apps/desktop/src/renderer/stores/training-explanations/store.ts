import { create } from "zustand";
import { persist } from "zustand/middleware";

interface TrainingExplanationsState {
	shown: boolean;
	setShown: (shown: boolean) => void;
}

/** Whether the training pages explain their words. */
export const useTrainingExplanationsStore = create<TrainingExplanationsState>()(
	persist(
		(set) => ({
			shown: true,
			setShown: (shown) => set({ shown }),
		}),
		{ name: "training-explanations" },
	),
);
