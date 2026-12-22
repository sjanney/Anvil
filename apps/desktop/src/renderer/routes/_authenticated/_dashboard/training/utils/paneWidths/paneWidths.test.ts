import { expect, test } from "bun:test";
import { paneWidths } from "./paneWidths";

const at = (available: number | null, isAgentOpen = true) =>
	paneWidths({ available, list: 300, agent: 360, isAgentOpen });

test("keeps the saved widths when there is room", () => {
	expect(at(1400)).toMatchObject({ list: 300, agent: 360, showsAgent: true });
});

test("shrinks the panes before the page", () => {
	expect(at(1040)).toMatchObject({ list: 240, agent: 360, showsAgent: true });
	expect(at(1000)).toMatchObject({ list: 240, agent: 320, showsAgent: true });
});

test("hides the agent when it does not fit, and then shows one pane", () => {
	expect(at(900)).toMatchObject({ hasAgentRoom: false, showsAgent: false });
	expect(at(900).isNarrow).toBe(false);
	expect(at(600).isNarrow).toBe(true);
});

test("gives the room of a closed agent to the page and list", () => {
	expect(at(1040, false)).toMatchObject({
		list: 300,
		hasAgentRoom: true,
		showsAgent: false,
	});
	expect(at(null).showsAgent).toBe(false);
});
