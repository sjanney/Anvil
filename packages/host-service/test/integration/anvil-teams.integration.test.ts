import { expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Server } from "@superset/pty-daemon";
import { eq } from "drizzle-orm";
import {
	hostAgentConfigs,
	projects,
	terminalSessions,
	workspaces,
} from "../../src/db/schema";
import { disposeDaemonClient } from "../../src/terminal/daemon-client-singleton";
import {
	initTerminalBaseEnv,
	resetTerminalBaseEnvForTests,
} from "../../src/terminal/env";
import { __resetSessionsForTesting } from "../../src/terminal/terminal";
import { __setAccountShellForTesting } from "../../src/terminal/user-shell";
import { cloudFlows } from "../helpers/cloud-fakes";
import { createBasicScenario } from "../helpers/scenarios";

const isolatedHome = process.env.SUPERSET_HOME_DIR ?? "";

test("a team works in real workspaces, and a later task can merge an earlier one", async () => {
	const scenario = await createBasicScenario({
		hostOptions: { apiOverrides: cloudFlows.workspaceCreateOk() },
	});
	const { db, trpc } = scenario.host;
	const root = mkdtempSync(join(tmpdir(), "anvil-teams-"));
	const socketPath = join(root, "pty-daemon.sock");
	let pid = 6000;
	const server = new Server({
		socketPath,
		daemonVersion: "0.0.0-anvil-teams-test",
		spawnPty: ({ meta }) => {
			let onData = (_: Buffer) => {};
			let onExit = (_: { code: number | null; signal: number | null }) => {};
			return {
				pid: ++pid,
				meta,
				write: (data) => {
					queueMicrotask(() => onData(Buffer.from(data)));
				},
				resize: () => {},
				kill: () => onExit({ code: null, signal: 9 }),
				onData: (callback) => {
					onData = callback;
				},
				onExit: (callback) => {
					onExit = callback;
				},
				getMasterFd: () => 0,
			};
		},
	});
	try {
		await server.listen();
		process.env.SUPERSET_PTY_DAEMON_SOCKET = socketPath;
		process.env.SUPERSET_HOME_DIR = root;
		__setAccountShellForTesting("/bin/sh");
		initTerminalBaseEnv({
			PATH: process.env.PATH ?? "/usr/bin:/bin",
			HOME: root,
			SHELL: "/bin/sh",
		});
		db.update(projects)
			.set({ worktreeBaseDir: join(root, "worktrees") })
			.run();
		const agent = crypto.randomUUID();
		db.insert(hostAgentConfigs)
			.values({
				id: agent,
				presetId: "custom",
				label: "Worker",
				command: "echo",
				promptTransport: "argv",
				displayOrder: 0,
			})
			.run();
		const { id } = await trpc.anvilTeams.start.mutate({
			projectId: scenario.projectId,
			workspaceId: scenario.workspaceId,
			name: "Tokenizer",
			goal: "Build it",
			tasks: [
				{ key: "data", title: "Data", instructions: "Write it", agent },
				{
					key: "train",
					title: "Train",
					instructions: "Use it",
					agent,
					dependsOn: ["data"],
				},
			],
		});
		const running = async (key: string) => {
			for (;;) {
				const { tasks } = await trpc.anvilTeams.get.query({ id });
				const task = tasks.find((other) => other.key === key);
				if (task?.status === "failed") throw new Error(task.reason ?? "");
				if (task?.waitReason === "disk_low")
					throw new Error("This test needs 10 GB of free disk space");
				if (task?.status === "running") {
					const workspace = db
						.select()
						.from(workspaces)
						.where(eq(workspaces.id, task.workspaceId ?? ""))
						.get();
					if (!workspace) throw new Error("The workspace is missing");
					const git = (...args: string[]) =>
						execFileSync("git", args, {
							cwd: workspace.worktreePath,
							encoding: "utf8",
						});
					return { task, workspace, git };
				}
				await Bun.sleep(10);
			}
		};

		const data = await running("data");
		expect(data.workspace.branch).toBe(data.task.branch ?? "");
		const report = { id: data.task.id, summary: "Wrote data.txt" };
		writeFileSync(join(data.workspace.worktreePath, "data.txt"), "rows");
		await expect(trpc.anvilTeams.reportDone.mutate(report)).rejects.toThrow(
			"not committed",
		);
		data.git("add", ".");
		data.git("commit", "-m", "data");
		await trpc.anvilTeams.reportDone.mutate(report);

		const train = await running("train");
		train.git("merge", data.task.branch ?? "");
		expect(train.git("show", "HEAD:data.txt")).toBe("rows");

		await trpc.anvilTeams.stop.mutate({ id });
		const terminal = db
			.select()
			.from(terminalSessions)
			.where(eq(terminalSessions.id, train.task.terminalId ?? ""))
			.get();
		expect(terminal?.status).toBe("disposed");
	} finally {
		__resetSessionsForTesting();
		await disposeDaemonClient();
		resetTerminalBaseEnvForTests();
		__setAccountShellForTesting(undefined);
		await server.close();
		await scenario.dispose();
		rmSync(root, { recursive: true, force: true });
		delete process.env.SUPERSET_PTY_DAEMON_SOCKET;
		process.env.SUPERSET_HOME_DIR = isolatedHome;
	}
});
