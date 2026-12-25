import { afterEach, expect, mock, test } from "bun:test";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { AgentStart } from "./AgentStart";

afterEach(cleanup);

test("a question stays in the box until a chat can start", () => {
	const onAsk = mock();
	const show = (isBusy: boolean) => (
		<AgentStart suggestions={[]} isBusy={isBusy} onAsk={onAsk} />
	);
	const { rerender } = render(show(true));
	const box = screen.getByRole<HTMLTextAreaElement>("textbox");
	fireEvent.change(box, { target: { value: "Why?" } });
	fireEvent.keyDown(box, { key: "Enter" });
	expect(onAsk).not.toHaveBeenCalled();
	expect(box.value).toBe("Why?");

	rerender(show(false));
	fireEvent.keyDown(box, { key: "Enter" });
	expect(onAsk).toHaveBeenCalledWith("Why?");
});
