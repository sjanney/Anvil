import { afterEach, expect, spyOn, test } from "bun:test";
import type { ComponentType } from "react";
import {
	settle,
	startTestHost,
} from "renderer/lib/anvil-demo/fixtures/testHost";
import { clearDrafts, setDraft } from "../hooks/useDraftState";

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
	clearDrafts("evals.");
	for (const spy of spies) spy.mockRestore();
	host.restore();
});

async function open(search: object, at = host) {
	spies = [
		// The header needs the window of the app.
		spyOn(pageHeader, "PageHeader").mockReturnValue(null as never),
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
const picker = () => document.getElementById("eval-model") as HTMLElement;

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

test("a retry does not start the part that did start", async () => {
	const started: string[] = [];
	let isRefused = true;
	host = startTestHost({
		"anvilRuns.checkpoints": () => [
			{ ...checkpoint("a"), baseModel: "org/base" },
		],
		"anvilRuns.modelDownloads": () => [
			{ id: "org/base", status: "downloaded" },
		],
		"anvilRuns.evaluate": ({ name }: { name: string }) => {
			if (isRefused && started.length === 1) throw new Error("Refused");
			started.push(name);
			return { id: name };
		},
	});
	await open(linkToA);
	for (const field of ["prompt-first", "expected-first"])
		fireEvent.change(
			document.querySelector(`[name="${field}"]`) as HTMLElement,
			{ target: { value: "4" } },
		);
	const start = screen.getByRole("button", { name: "Run eval" });
	fireEvent.click(start);
	await act(settle);
	expect(started).toEqual(["Eval of Run a"]);

	isRefused = false;
	fireEvent.click(start);
	await act(settle);
	expect(started).toEqual(["Eval of Run a", "Eval of Run a (base model)"]);
});

test("the longest answer that you choose goes to the eval", async () => {
	const sent: (number | undefined)[] = [];
	host = startTestHost({
		...checkpoints,
		"anvilRuns.evaluate": ({ maxTokens }: { maxTokens?: number }) => {
			sent.push(maxTokens);
			return { id: "eval" };
		},
	});
	await open(linkToA);
	for (const [field, value] of [
		["prompt-first", "2 + 2"],
		["expected-first", "4"],
		["maxTokens", "500"],
	])
		fireEvent.change(
			document.querySelector(`[name="${field}"]`) as HTMLElement,
			{ target: { value } },
		);
	fireEvent.click(screen.getByRole("button", { name: "Run eval" }));
	await act(settle);
	expect(sent).toEqual([500]);
});

test("the scoring that you choose goes to the eval", async () => {
	const sent: string[] = [];
	host = startTestHost({
		...checkpoints,
		"anvilRuns.evaluate": ({ scoring }: { scoring: string }) => {
			sent.push(scoring);
			return { id: "eval" };
		},
	});
	setDraft("evals.text", { scoring: "number" });
	await open(linkToA);
	for (const field of ["prompt-first", "expected-first"])
		fireEvent.change(
			document.querySelector(`[name="${field}"]`) as HTMLElement,
			{ target: { value: "4" } },
		);
	fireEvent.click(screen.getByRole("button", { name: "Run eval" }));
	await act(settle);
	expect(sent).toEqual(["number"]);
});

test("saved examples stay a test set, also after an edit", async () => {
	const saved: { name: string; examples: object[] }[] = [];
	const sent: { testSet?: string; examples?: object[]; scoring: string }[] = [];
	host = startTestHost({
		...checkpoints,
		"anvilRuns.testSets.list": () =>
			saved.map(({ name, examples }, index) => ({
				id: index,
				name,
				version: index + 1,
				count: examples.length,
				createdAt: 1,
			})),
		"anvilRuns.testSets.save": (input: (typeof saved)[number]) => {
			saved.push(input);
			return { name: input.name, version: saved.length, isNew: true };
		},
		"anvilRuns.evaluate": (input: (typeof sent)[number]) => {
			sent.push(input);
			return { id: "eval" };
		},
	});
	await open(linkToA);
	const type = (field: HTMLElement | null, value: string) =>
		fireEvent.change(field as HTMLElement, { target: { value } });
	const click = async (name: string) => {
		fireEvent.click(screen.getByRole("button", { name }));
		await act(settle);
	};
	type(document.querySelector('[name^="prompt-"]'), "2 + 2");
	type(document.querySelector('[name^="expected-"]'), "4");
	await click("Save as a test set");
	type(screen.getByLabelText("Name of the test set"), "math");
	await click("Save");

	await click("Edit");
	type(document.querySelector('[name^="expected-"]'), "four");
	await click("Save as a test set");
	await click("Save");
	expect(saved).toMatchObject([
		{ name: "math", examples: [{ prompt: "2 + 2", expected: "4" }] },
		{ name: "math", examples: [{ prompt: "2 + 2", expected: "four" }] },
	]);

	await click("Run eval");
	expect(sent).toMatchObject([{ testSet: "math@2", scoring: "exact" }]);
	expect(sent[0]).not.toHaveProperty("examples");
});
