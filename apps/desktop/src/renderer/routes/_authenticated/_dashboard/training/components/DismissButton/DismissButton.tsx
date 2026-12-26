import { useLingui } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import { LuX } from "react-icons/lu";

/** Covers the end of a list row while the pointer or the focus is on the row. */
export function DismissButton({
	name,
	onDismiss,
}: {
	name: string;
	onDismiss: () => void;
}) {
	const { t } = useLingui();
	return (
		<Button
			variant="secondary"
			size="icon-xs"
			aria-label={t`Dismiss ${name}`}
			title={t`Dismiss`}
			onClick={onDismiss}
			className="absolute right-1 z-10 opacity-0 focus-visible:opacity-100 group-focus-within/row:opacity-100 group-hover/row:opacity-100"
		>
			<LuX aria-hidden className="size-3.5" />
		</Button>
	);
}
