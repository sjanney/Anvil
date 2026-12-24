import type { ProviderId } from "@anvil/core";
import { cn } from "@superset/ui/utils";
import basetenBlack from "renderer/assets/icons/baseten-mark-black.svg";
import basetenWhite from "renderer/assets/icons/baseten-mark-white.svg";
import runpodPurple from "renderer/assets/icons/runpod-mark-purple.svg";
import runpodWhite from "renderer/assets/icons/runpod-mark-white.svg";

const MARKS: Record<ProviderId, { light: string; dark: string }> = {
	runpod: { light: runpodPurple, dark: runpodWhite },
	baseten: { light: basetenBlack, dark: basetenWhite },
};

/**
 * The mark of a provider, beside its name. The files are the originals:
 * the brand rules of both forbid a change of color or shape.
 * https://www.runpod.io/brandkit and https://www.baseten.co/brand
 */
export function ProviderLogo({
	provider,
	className,
}: {
	provider: ProviderId;
	className?: string;
}) {
	const { light, dark } = MARKS[provider];
	const shared = cn("size-3.5 shrink-0 object-contain", className);
	return (
		<>
			<img src={light} alt="" className={cn(shared, "dark:hidden")} />
			<img src={dark} alt="" className={cn(shared, "hidden dark:block")} />
		</>
	);
}
