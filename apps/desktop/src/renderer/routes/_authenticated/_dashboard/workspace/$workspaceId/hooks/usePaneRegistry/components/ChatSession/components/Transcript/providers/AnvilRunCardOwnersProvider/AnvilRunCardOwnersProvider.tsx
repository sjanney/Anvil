import { createContext, useContext } from "react";

const AnvilRunCardOwnersContext = createContext<ReadonlyMap<string, string>>(
	new Map(),
);

export const AnvilRunCardOwnersProvider = AnvilRunCardOwnersContext.Provider;

export function useAnvilRunCardOwners(): ReadonlyMap<string, string> {
	return useContext(AnvilRunCardOwnersContext);
}
