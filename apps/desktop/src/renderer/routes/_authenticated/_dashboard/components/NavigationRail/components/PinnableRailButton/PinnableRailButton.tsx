import { Trans } from "@lingui/react/macro";
import {
	ContextMenu,
	ContextMenuContent,
	ContextMenuItem,
	ContextMenuTrigger,
} from "@superset/ui/context-menu";
import { cn } from "@superset/ui/utils";
import { LuPin, LuPinOff } from "react-icons/lu";
import { RailButton } from "renderer/routes/_authenticated/_dashboard/components/RailButton";
import type { RailDestination } from "../../hooks/useRailDestinations";
import { useRailPinsStore } from "../../stores/railPinsStore";
import { RailAlertDot } from "../RailAlertDot";

interface PinnableRailButtonProps {
	destination: RailDestination;
	expanded?: boolean;
}

export function PinnableRailButton({
	destination,
	expanded,
}: PinnableRailButtonProps) {
	const setPinned = useRailPinsStore((state) => state.setPinned);

	return (
		<ContextMenu>
			<ContextMenuTrigger asChild>
				<div>
					<RailButton
						label={destination.alertLabel ?? destination.label}
						expanded={expanded}
						displayLabel={destination.label}
						icon={destination.icon}
						isIconFilled={destination.isIconFilled}
						isActive={destination.isActive}
						onClick={destination.onClick}
						badge={
							destination.alertLabel ? (
								<RailAlertDot
									count={destination.alertCount}
									className={cn(
										expanded
											? "shrink-0"
											: destination.alertCount
												? "absolute top-0 right-0"
												: "absolute top-2 right-2",
										destination.alertClassName,
									)}
								/>
							) : undefined
						}
					/>
				</div>
			</ContextMenuTrigger>
			<ContextMenuContent>
				<ContextMenuItem
					onSelect={() => setPinned(destination.id, !destination.isPinned)}
				>
					{destination.isPinned ? (
						<>
							<LuPinOff className="size-4" />
							<Trans>Unpin</Trans>
						</>
					) : (
						<>
							<LuPin className="size-4" />
							<Trans>Pin</Trans>
						</>
					)}
				</ContextMenuItem>
			</ContextMenuContent>
		</ContextMenu>
	);
}
