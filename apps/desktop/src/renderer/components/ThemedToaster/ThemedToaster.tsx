import { Toaster } from "@superset/ui/sonner";
import { createPortal } from "react-dom";
import { useTheme } from "renderer/stores/theme/store";

/** Under the header and away from the composer and page actions. */
const OFFSET = { top: 56 };

export function ThemedToaster() {
	const theme = useTheme();
	// A native browser view gives way only to layers outside the app root.
	return createPortal(
		<Toaster
			expand
			position="top-center"
			offset={OFFSET}
			theme={theme?.type ?? "dark"}
		/>,
		document.body,
	);
}
