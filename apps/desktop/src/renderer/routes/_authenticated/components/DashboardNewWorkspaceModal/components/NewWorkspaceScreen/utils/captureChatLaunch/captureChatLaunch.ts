import type { ChatLaunch } from "renderer/stores/chat-launch";

/** Parts of the page that travel into the chat, so the copy must not show them. */
const TRAVELS = "[data-start-composer], [data-start-mark]";

/** Reads the page before it goes away. Null when it has no composer on screen. */
export function captureChatLaunch(
	page: HTMLElement,
): Pick<ChatLaunch, "page" | "from"> | null {
	const composer = page.querySelector("[data-start-composer]");
	const text = composer?.querySelector(".prompt-input-editor");
	if (!composer || !text) return null;
	const copy = page.cloneNode(true) as HTMLElement;
	for (const part of copy.querySelectorAll<HTMLElement>(TRAVELS))
		part.style.visibility = "hidden";
	const mark = page.querySelector("[data-start-mark]");
	return {
		page: copy,
		from: {
			composer: composer.getBoundingClientRect(),
			text: text.getBoundingClientRect(),
			mark: mark?.getBoundingClientRect() ?? null,
		},
	};
}
