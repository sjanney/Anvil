import { createContext, useContext } from "react";

const MessageScopeContext = createContext("");

export const MessageScopeProvider = MessageScopeContext.Provider;

/** The ID of the message around a block. Empty outside a message. */
export function useMessageScope() {
	return useContext(MessageScopeContext);
}
