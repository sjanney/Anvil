import { afterEach, beforeEach, expect, spyOn, test } from "bun:test";
import { act, cleanup, renderHook } from "@testing-library/react";
import * as openNew from "renderer/hooks/useOpenNewWorkspace";
import { useNewWorkspaceDraftStore } from "renderer/stores/new-workspace-draft";
import { useStartTrainingChat } from "./useStartTrainingChat";

const texts = () =>
	useNewWorkspaceDraftStore
		.getState()
		.promptDraft.map((segment) => "text" in segment && segment.text);

let spy: ReturnType<typeof spyOn>;
beforeEach(() => {
	spy = spyOn(openNew, "useOpenNewSession").mockReturnValue(() => {});
	useNewWorkspaceDraftStore.getState().resetDraft();
});
afterEach(() => {
	cleanup();
	spy.mockRestore();
	useNewWorkspaceDraftStore.getState().resetDraft();
});

test("a prompt that a person wrote stays, and the new one comes after it", () => {
	useNewWorkspaceDraftStore
		.getState()
		.updateDraft({ promptDraft: [{ type: "text", text: "My own words" }] });
	const { result } = renderHook(() => useStartTrainingChat());
	act(() => result.current("Use this model", "org/model"));
	expect(texts()).toEqual(["My own words", "Use this model"]);
	expect(useNewWorkspaceDraftStore.getState().trainingBaseModel).toBe(
		"org/model",
	);
});

test("a prompt that a button wrote gives way to the next one", () => {
	const { result } = renderHook(() => useStartTrainingChat());
	act(() => result.current("Use model A", "org/a"));
	act(() => result.current("Prepare dataset B"));
	expect(texts()).toEqual(["Prepare dataset B"]);
	expect(useNewWorkspaceDraftStore.getState().trainingBaseModel).toBe(
		undefined,
	);
});
