import { cn } from "@superset/ui/utils";
import { PreUpdateConfirmPopover } from "renderer/components/PreUpdateConfirmPopover";
import { useUpdateControl } from "renderer/hooks/useUpdateControl";
import { UpdateButtonView } from "./components/UpdateButtonView";

interface UpdateButtonProps {
	iconOnly?: boolean;
	tooltipSide?: "top" | "right" | "bottom";
	className?: string;
}

/** Renders nothing while the app is up to date. */
export function UpdateButton({
	iconOnly,
	tooltipSide = "bottom",
	className,
}: UpdateButtonProps) {
	const { phase, activate, preUpdateConfirm, ...state } = useUpdateControl();

	if (!phase) return null;

	return (
		<div
			className={cn(
				"no-drag flex shrink-0 animate-in fade-in zoom-in-95 duration-300",
				className,
			)}
		>
			<PreUpdateConfirmPopover
				{...preUpdateConfirm}
				side={tooltipSide === "bottom" ? "bottom" : "top"}
			>
				<UpdateButtonView
					{...state}
					phase={phase}
					iconOnly={iconOnly}
					tooltipSide={tooltipSide}
					onActivate={activate}
				/>
			</PreUpdateConfirmPopover>
		</div>
	);
}
