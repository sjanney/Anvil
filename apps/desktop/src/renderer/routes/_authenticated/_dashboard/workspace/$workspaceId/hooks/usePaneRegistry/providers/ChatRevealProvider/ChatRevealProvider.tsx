import { createContext, type ReactNode, useContext } from "react";

const ChatRevealContext = createContext<(() => void) | null>(null);

/** Lets the composer bring its own pane to the front, for text added from another pane. */
export function ChatRevealProvider({
	reveal,
	children,
}: {
	reveal: () => void;
	children: ReactNode;
}) {
	return (
		<ChatRevealContext.Provider value={reveal}>
			{children}
		</ChatRevealContext.Provider>
	);
}

/** Null where the chat has no pane, such as the New chat page. */
export function useRevealChat(): (() => void) | null {
	return useContext(ChatRevealContext);
}
