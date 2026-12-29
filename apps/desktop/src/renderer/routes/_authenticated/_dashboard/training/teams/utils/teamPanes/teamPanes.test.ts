import { expect, test } from "bun:test";
import { teamPanes } from "./teamPanes";

const at = (available: number, isWorkerOpen: boolean, isTeamOpen = true) =>
	teamPanes({ available, list: 300, worker: 360, isTeamOpen, isWorkerOpen });

test("shows the list, the team and the worker when there is room", () => {
	expect(at(1400, true)).toMatchObject({
		showsList: true,
		showsTeam: true,
		showsWorker: true,
	});
});

test("the list gives way to the worker, and then the team", () => {
	expect(at(860, true)).toMatchObject({
		showsList: false,
		showsTeam: true,
		showsWorker: true,
		workerWidth: 360,
	});
	expect(at(600, true)).toMatchObject({
		showsList: false,
		showsTeam: false,
		showsWorker: true,
	});
});

test("without a worker, a narrow window shows the list or the team", () => {
	expect(at(860, false)).toMatchObject({ showsList: true, showsTeam: true });
	expect(at(600, false)).toMatchObject({ showsList: false, showsTeam: true });
	expect(at(600, false, false)).toMatchObject({
		showsList: true,
		showsTeam: false,
	});
});
