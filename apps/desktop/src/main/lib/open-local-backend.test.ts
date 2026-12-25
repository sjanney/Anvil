import { expect, mock, test } from "bun:test";
import {
	AnvilBackendError,
	type AnvilBackendFailure,
	type startAnvilBackend,
} from "./anvil-backend";
import { openLocalBackend } from "./open-local-backend";

// Only Electron sets it.
Object.defineProperty(process, "resourcesPath", {
	value: process.resourcesPath ?? "/resources",
	configurable: true,
});

const session = {
	token: "token",
	expiresAt: "2030-01-01T00:00:00.000Z",
	organizationId: "7b0f3c1e-6f0a-4c59-9d5e-0d7a1f3f8a11",
};

type Options = Parameters<typeof startAnvilBackend>[0];

/** A backend that refuses to start while another one has the data folder. */
function harness({ isWanted = true, failedInstalls = 0 } = {}) {
	let isRunning = false;
	let options: Options | undefined;
	const deps = {
		start: mock(async (given: Options) => {
			if (isRunning) throw new AnvilBackendError("in-use");
			isRunning = true;
			options = given;
			const stop = async () => {
				await Promise.resolve();
				isRunning = false;
			};
			return { session, stop };
		}),
		install: mock(async () => {
			if (failedInstalls-- > 0) throw new Error("disk full");
		}),
		askAfterFailedStart: mock(async (_reason: AnvilBackendFailure) => isWanted),
		askAfterStop: mock(async (_reason: AnvilBackendFailure) => isWanted),
	};
	return { deps, giveUp: () => options?.onGaveUp?.("error") };
}

test("a second try works after the session could not be saved", async () => {
	const { deps } = harness({ failedInstalls: 1 });
	expect(await openLocalBackend(() => {}, deps)).toBe(true);
	expect(deps.start).toHaveBeenCalledTimes(2);
	expect(deps.askAfterFailedStart.mock.calls).toEqual([["error"]]);
});

test("ends when the user quits after a failed start", async () => {
	const { deps } = harness({ failedInstalls: 1, isWanted: false });
	expect(await openLocalBackend(() => {}, deps)).toBe(false);
	expect(deps.start).toHaveBeenCalledTimes(1);
});

test.each([
	{ isWanted: true, quits: 0 },
	{ isWanted: false, quits: 1 },
])("asks the user when the backend gave up: %o", async ({
	isWanted,
	quits,
}) => {
	const { deps, giveUp } = harness({ isWanted });
	const quit = mock(() => {});
	await openLocalBackend(quit, deps);
	expect(await giveUp()).toBe(isWanted);
	expect(deps.askAfterStop).toHaveBeenCalledTimes(1);
	expect(quit).toHaveBeenCalledTimes(quits);
});
