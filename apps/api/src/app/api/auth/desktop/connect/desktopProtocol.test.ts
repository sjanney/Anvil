import { describe, expect, test } from "bun:test";

import { isDesktopProtocol } from "./desktopProtocol";

describe("isDesktopProtocol", () => {
	test("accepts the schemes the desktop registers", () => {
		expect(isDesktopProtocol("anvil")).toBe(true);
		expect(isDesktopProtocol("anvil-dev")).toBe(true);
		expect(isDesktopProtocol("anvil-my-worktree2")).toBe(true);
		expect(isDesktopProtocol("Anvil")).toBe(true);
	});

	test("rejects anything that could redirect the token elsewhere", () => {
		expect(isDesktopProtocol("https")).toBe(false);
		expect(isDesktopProtocol("https://attacker.example/?x=")).toBe(false);
		expect(isDesktopProtocol("anvil://evil")).toBe(false);
		expect(isDesktopProtocol("paradev-dev")).toBe(false);
		expect(isDesktopProtocol("anvil-")).toBe(false);
		expect(isDesktopProtocol("anvils")).toBe(false);
		expect(isDesktopProtocol("javascript")).toBe(false);
		expect(isDesktopProtocol("")).toBe(false);
	});
});
