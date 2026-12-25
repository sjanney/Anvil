import { afterEach, expect, spyOn, test } from "bun:test";
import type { ComponentType } from "react";
import {
	settle,
	startTestHost,
} from "renderer/lib/anvil-demo/fixtures/testHost";
import { clearDrafts } from "../hooks/useDraftState";

(
	globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const { act, cleanup, fireEvent, render, screen } = await import(
	"@testing-library/react"
);
const pageHeader = await import("../../components/PageHeader");
const { Route } = await import("./page");

const Page = Route.options.component as ComponentType;
let host: ReturnType<typeof startTestHost>;
let spies: { mockRestore: () => void }[] = [];

afterEach(() => {
	cleanup();
	clearDrafts("playground.");
	for (const spy of spies) spy.mockRestore();
	host.restore();
});

async function open(search: object, at = host) {
	spies = [
		// The header needs the window of the app.
		spyOn(pageHeader, "PageHeader").mockImplementation(({ end }) => <>{end}</>),
		spyOn(Route, "useSearch").mockReturnValue(search as never),
	];
	const page = render(<Page />, at);
	await act(settle);
	return page;
}

const checkpoint = (runId: string) => ({
	runId,
	runName: `Run ${runId}`,
	name: "final",
	updatedAt: 1,
	baseModel: null,
});
const checkpoints = {
	"anvilRuns.checkpoints": () => ["a", "b"].map(checkpoint),
};
const linkToA = { run: "a", checkpoint: "final" };
async function* written(answer: object) {
	yield { type: "answer", answer };
}
const picker = () => document.getElementById("playground-model") as HTMLElement;

test("a new click on a link to a model wins over an older choice", async () => {
	host = startTestHost(checkpoints);
	const first = await open(linkToA);
	expect(picker().textContent).toContain("Run a");
	fireEvent.click(picker());
	fireEvent.click(screen.getByRole("option", { name: /Run b/ }));
	expect(picker().textContent).toContain("Run b");
	first.unmount();

	// Back to the page is the same place in the history.
	const back = await open(linkToA);
	expect(picker().textContent).toContain("Run b");
	back.unmount();

	host.restore();
	host = startTestHost(checkpoints);
	await open(linkToA);
	expect(picker().textContent).toContain("Run a");
});

test("the options go to the model with the prompt", async () => {
	const sent: object[] = [];
	host = startTestHost({
		...checkpoints,
		"anvilRuns.playgroundStream": (input: object) => {
			sent.push(input);
			return written({ text: "Hi", cut: false, leftOut: 0 });
		},
	});
	await open(linkToA);
	const write = (label: string, value: string) =>
		fireEvent.change(screen.getByLabelText(label), { target: { value } });
	const ask = async () => {
		// The test DOM takes 0.7 for a wrong step of 0.1, so a click does not submit.
		fireEvent.submit(document.querySelector("form") as HTMLElement);
		await act(settle);
	};
	write("Prompt", "Hello");
	await ask();
	fireEvent.click(screen.getByRole("button", { name: "Options" }));
	write("Prompt", "Hello");
	write("System prompt", "Be brief.");
	write("Temperature", "0.7");
	write("Longest answer, in tokens", "20");
	await ask();
	expect(sent).toEqual([
		expect.objectContaining({ prompt: "Hello", maxTokens: 256 }),
		expect.objectContaining({
			prompt: "Hello",
			system: "Be brief.",
			temperature: 0.7,
			maxTokens: 20,
		}),
	]);
});

test("a follow-up brings the earlier answers of the same model", async () => {
	const sent: { prompt: string; history: object[] }[] = [];
	host = startTestHost({
		...checkpoints,
		"anvilRuns.playgroundStream": (input: (typeof sent)[number]) => {
			sent.push(input);
			if (input.prompt === "Fail") throw new Error("No memory left");
			return written({
				text: `Answer ${sent.length}`,
				cut: false,
				leftOut: 0,
			});
		},
	});
	await open(linkToA);
	const prompt = screen.getByLabelText("Prompt") as HTMLTextAreaElement;
	const ask = async (value: string) => {
		fireEvent.change(prompt, { target: { value } });
		fireEvent.submit(document.querySelector("form") as HTMLElement);
		await act(settle);
	};
	await ask("One");
	expect(prompt.value).toBe("");
	await ask("Fail");
	expect(prompt.value).toBe("Fail");
	await ask("Two");
	// The question that failed is not a part of the conversation of the model.
	expect(sent.at(-1)?.history).toEqual([{ prompt: "One", answer: "Answer 1" }]);
	expect(screen.getByText("Answer 1")).toBeTruthy();

	fireEvent.click(picker());
	fireEvent.click(screen.getByRole("option", { name: /Run b/ }));
	await ask("Three");
	expect(sent.at(-1)?.history).toEqual([]);
	expect(screen.queryByText("Answer 1")).toBeNull();

	fireEvent.click(screen.getByRole("button", { name: "Start over" }));
	await ask("Four");
	expect(sent.at(-1)?.history).toEqual([]);
});

test("shows the text while the model writes it", async () => {
	const end = Promise.withResolvers<void>();
	host = startTestHost({
		...checkpoints,
		"anvilRuns.playgroundStream": async function* () {
			yield { type: "text", text: "Hel" };
			yield { type: "text", text: "lo wor" };
			await end.promise;
			yield* written({ text: "Hello world", cut: false, leftOut: 0 });
		},
	});
	await open(linkToA);
	fireEvent.change(screen.getByLabelText("Prompt"), {
		target: { value: "Hi" },
	});
	fireEvent.submit(document.querySelector("form") as HTMLElement);
	await act(settle);
	expect(screen.getByText("Hello wor")).toBeTruthy();
	end.resolve();
	await act(settle);
	expect(screen.getByText("Hello world")).toBeTruthy();
});
