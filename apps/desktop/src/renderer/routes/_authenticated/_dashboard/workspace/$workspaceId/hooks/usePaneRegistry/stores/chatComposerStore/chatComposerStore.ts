import { create } from "zustand";

export interface ChatComposerTarget {
	addFiles(files: File[]): void;
	/** ANVIL: adds a quote card, as "Add to chat" on a reply does. */
	addQuote(text: string): void;
	/** ANVIL: brings the chat to the front and focuses it. */
	reveal(): void;
}

interface MountedComposer {
	workspaceId: string;
	target: ChatComposerTarget;
	focusOrder: number;
}

let focusCount = 0;

type AddToComposer = (target: ChatComposerTarget) => void;

interface ChatComposerStore {
	composers: Record<string, MountedComposer>;
	/** ANVIL: by workspace, what the next composer that mounts there receives. */
	waiting: Record<string, AddToComposer[]>;
	/** ANVIL: returns a function that cancels it. */
	addOnMount: (workspaceId: string, add: AddToComposer) => () => void;
	register: (
		id: string,
		workspaceId: string,
		target: ChatComposerTarget,
	) => void;
	markActive: (id: string) => void;
	unregister: (id: string) => void;
}

export const useChatComposerStore = create<ChatComposerStore>()((set, get) => ({
	composers: {},
	waiting: {},
	addOnMount: (workspaceId, add) => {
		const update = (change: (adds: AddToComposer[]) => AddToComposer[]) =>
			set(({ waiting }) => ({
				waiting: {
					...waiting,
					[workspaceId]: change(waiting[workspaceId] ?? []),
				},
			}));
		update((adds) => [...adds, add]);
		return () => update((adds) => adds.filter((other) => other !== add));
	},
	register: (id, workspaceId, target) => {
		const { [workspaceId]: adds = [], ...waiting } = get().waiting;
		set((state) => ({
			waiting,
			composers: {
				...state.composers,
				[id]: { workspaceId, target, focusOrder: 0 },
			},
		}));
		for (const add of adds) add(target);
	},
	markActive: (id) =>
		set((state) => {
			const composer = state.composers[id];
			if (!composer) return state;
			return {
				composers: {
					...state.composers,
					[id]: { ...composer, focusOrder: ++focusCount },
				},
			};
		}),
	unregister: (id) =>
		set((state) => {
			const { [id]: _removed, ...rest } = state.composers;
			return { composers: rest };
		}),
}));

export function lastActiveChatComposer(
	composers: Record<string, MountedComposer>,
	workspaceId: string,
): ChatComposerTarget | null {
	let latest: MountedComposer | null = null;
	for (const composer of Object.values(composers)) {
		if (composer.workspaceId !== workspaceId) continue;
		if (!latest || composer.focusOrder > latest.focusOrder) {
			latest = composer;
		}
	}
	return latest?.target ?? null;
}
