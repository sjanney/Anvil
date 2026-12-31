import { providerIds, providerName } from "@anvil/core";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { ProviderLogo } from "./ProviderLogo";

const meta = {
	component: ProviderLogo,
	args: { provider: "runpod" },
	render: () => (
		<ul className="space-y-3 text-[13px]">
			{providerIds.map((provider) => (
				<li key={provider} className="flex items-center gap-2">
					<ProviderLogo provider={provider} />
					<ProviderLogo provider={provider} className="size-6" />
					{providerName(provider)}
				</li>
			))}
		</ul>
	),
} satisfies Meta<typeof ProviderLogo>;
export default meta;

export const All: StoryObj<typeof meta> = {};
