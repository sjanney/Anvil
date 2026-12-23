import { expect, test } from "bun:test";
import { isContactLost, isLocalRun, placeKey } from "./runPlace";

test("counts a run as local only without a remote place", () => {
	expect(isLocalRun({})).toBe(true);
	expect(isLocalRun({ place: { kind: "local" } })).toBe(true);
	expect(isLocalRun({ place: { kind: "ssh", machineId: "a" } })).toBe(false);
	expect(
		placeKey({ kind: "provider", provider: "runpod", gpuType: "A100" }),
	).toBe(placeKey({ kind: "provider", provider: "runpod" }));
});

test("forgets a lost contact when the run ends", () => {
	expect(isContactLost({ contactLostAt: 1, finishedAt: null })).toBe(true);
	expect(isContactLost({ contactLostAt: 1, finishedAt: 2 })).toBe(false);
});
