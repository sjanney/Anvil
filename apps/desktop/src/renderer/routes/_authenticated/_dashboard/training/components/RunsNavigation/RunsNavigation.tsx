import { useLingui } from "@lingui/react/macro";
import { LuActivity, LuFlaskConical } from "react-icons/lu";
import { SectionTabs } from "../SectionTabs";

export function RunsNavigation() {
	const { t } = useLingui();
	const runs = t({ message: "Runs", context: "training section" });
	return (
		<SectionTabs
			label={runs}
			tabs={[
				{ to: "/training", label: runs, icon: LuActivity },
				{
					to: "/training/experiments",
					label: t`Experiments`,
					icon: LuFlaskConical,
				},
			]}
		/>
	);
}
