import { create } from "zustand";

interface AnvilTourStore {
	/** The open step, or null while the tour is closed. */
	step: number | null;
	open: () => void;
	goTo: (step: number) => void;
	close: () => void;
}

export const useAnvilTourStore = create<AnvilTourStore>((set) => ({
	step: null,
	open: () => set({ step: 0 }),
	goTo: (step) => set({ step }),
	close: () => set({ step: null }),
}));
