import { Trans } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import { HiOutlineArrowRightOnRectangle } from "react-icons/hi2";
import { useSignOut } from "renderer/hooks/useSignOut";

export function OnboardingHelpLinks() {
	const signOut = useSignOut();

	return (
		<div className="no-drag flex items-center gap-1">
			<Button
				size="sm"
				variant="ghost"
				className="text-muted-foreground"
				onClick={async () => {
					await signOut();
				}}
			>
				<HiOutlineArrowRightOnRectangle />
				<Trans>Sign out</Trans>
			</Button>
		</div>
	);
}
