import { Trans } from "@lingui/react/macro";
import { cn } from "@superset/ui/utils";
import { useId } from "react";

interface SupersetLogoProps {
	className?: string;
	gradient?: boolean;
}

export function SupersetLogo({
	className,
	gradient = false,
}: SupersetLogoProps) {
	const reactId = useId();
	const gradientId = `superset-logo-gradient-${reactId}`;

	return (
		<svg
			width="190"
			height="50"
			viewBox="0 0 190 50"
			fill="none"
			xmlns="http://www.w3.org/2000/svg"
			className={cn("text-foreground", className)}
			aria-label="Anvil" // ANVIL: wordmark
		>
			<title>
				<Trans>Paradev</Trans>
			</title>
			{gradient && (
				<defs>
					<linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="0%">
						<stop offset="0%" stopColor="currentColor" stopOpacity="0.35" />
						<stop offset="45%" stopColor="currentColor" stopOpacity="0.45" />
						<stop offset="50%" stopColor="currentColor" stopOpacity="1" />
						<stop offset="55%" stopColor="currentColor" stopOpacity="0.45" />
						<stop offset="100%" stopColor="currentColor" stopOpacity="0.35" />
						<animate
							attributeName="x1"
							values="-100%;100%;100%"
							keyTimes="0;0.55;1"
							dur="1.6s"
							repeatCount="indefinite"
						/>
						<animate
							attributeName="x2"
							values="0%;200%;200%"
							keyTimes="0;0.55;1"
							dur="1.6s"
							repeatCount="indefinite"
						/>
					</linearGradient>
				</defs>
			)}
			<path
				d="M0 0H30V10H0ZM40 0H70V10H40ZM80 0H90V10H80ZM100 0H110V10H100ZM120 0H150V10H120ZM160 0H170V10H160ZM0 10H10V20H0ZM20 10H30V20H20ZM40 10H50V20H40ZM60 10H70V20H60ZM80 10H90V20H80ZM100 10H110V20H100ZM130 10H140V20H130ZM160 10H170V20H160ZM0 20H30V30H0ZM40 20H50V30H40ZM60 20H70V30H60ZM80 20H90V30H80ZM100 20H110V30H100ZM130 20H140V30H130ZM160 20H170V30H160ZM0 30H10V40H0ZM20 30H30V40H20ZM40 30H50V40H40ZM60 30H70V40H60ZM80 30H90V40H80ZM100 30H110V40H100ZM130 30H140V40H130ZM160 30H170V40H160ZM0 40H10V50H0ZM20 40H30V50H20ZM40 40H50V50H40ZM60 40H70V50H60ZM90 40H100V50H90ZM120 40H150V50H120ZM160 40H190V50H160Z"
				fill={gradient ? `url(#${gradientId})` : "currentColor"}
			/>
		</svg>
	);
}
