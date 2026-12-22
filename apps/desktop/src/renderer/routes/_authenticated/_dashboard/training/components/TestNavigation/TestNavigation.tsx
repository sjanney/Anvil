import { useLingui } from "@lingui/react/macro";
import { LuListChecks, LuMessageSquare } from "react-icons/lu";
import { SectionTabs } from "../SectionTabs";

export function TestNavigation() {
	const { t } = useLingui();
	return (
		<SectionTabs
			label={t({ message: "Test", context: "training section" })}
			tabs={[
				{
					to: "/training/playground",
					label: t`Playground`,
					icon: LuMessageSquare,
				},
				{ to: "/training/evals", label: t`Evals`, icon: LuListChecks },
			]}
		/>
	);
}
