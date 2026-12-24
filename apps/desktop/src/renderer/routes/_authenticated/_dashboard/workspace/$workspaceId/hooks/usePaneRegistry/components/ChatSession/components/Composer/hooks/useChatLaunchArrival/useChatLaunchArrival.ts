import { type RefObject, useLayoutEffect } from "react";
import { SLIDE_FOLLOWER_CLASSNAME } from "renderer/routes/_authenticated/_dashboard/components/SidebarSlide";
import { useChatLaunchStore } from "renderer/stores/chat-launch";

/** Hands the composer over between the New chat page and a chat. */
export function useChatLaunchArrival(
	rootRef: RefObject<HTMLElement | null>,
	workspaceId: string,
) {
	useLayoutEffect(() => {
		const root = rootRef.current;
		useChatLaunchStore.getState().arrive(workspaceId);
		return () => {
			const box = root
				?.querySelector(`.${SLIDE_FOLLOWER_CLASSNAME}`)
				?.getBoundingClientRect();
			// A chat in a hidden tab has no place to glide from.
			if (box?.width)
				useChatLaunchStore.getState().leave(box, performance.now());
		};
	}, [rootRef, workspaceId]);
}
