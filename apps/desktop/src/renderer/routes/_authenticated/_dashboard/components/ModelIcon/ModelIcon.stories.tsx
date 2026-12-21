import type { Meta, StoryObj } from "@storybook/react-vite";
import { ModelIcon } from "./ModelIcon";

const meta = {
	component: ModelIcon,
	args: { id: "Qwen/Qwen3-0.6B" },
} satisfies Meta<typeof ModelIcon>;

export default meta;
type Story = StoryObj<typeof meta>;

export const PublisherLogo: Story = {};
export const ModelInitials: Story = {
	args: { id: "sentence-transformers/all-MiniLM-L6-v2" },
};
