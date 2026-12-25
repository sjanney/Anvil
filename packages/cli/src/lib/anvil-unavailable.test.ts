import { afterEach, describe, expect, spyOn, test } from "bun:test";
import hostsAdd from "../commands/hosts/add/command";
import update from "../commands/update/command";
import { SshSession } from "./ssh-host-setup/ssh-session";

const fetchSpy = spyOn(globalThis, "fetch");
const sshSpy = spyOn(SshSession, "open");

afterEach(() => {
	fetchSpy.mockClear();
	sshSpy.mockClear();
});

const input = (args: object) => ({
	ctx: {} as never,
	args: args as never,
	options: { yes: true } as never,
	signal: new AbortController().signal,
});

describe("commands that install Paradev", () => {
	test("update stops before it downloads anything", async () => {
		await expect(update.run(input({}))).rejects.toThrow(/updates with it/);
		expect(fetchSpy).not.toHaveBeenCalled();
	});

	test("hosts add stops before it reaches the other machine", async () => {
		await expect(hostsAdd.run(input({ target: "user@box" }))).rejects.toThrow(
			/another machine as a host/,
		);
		expect(sshSpy).not.toHaveBeenCalled();
	});
});
