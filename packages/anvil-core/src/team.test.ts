import { expect, test } from "bun:test";
import { taskGraphError } from "./team";

const task = (key: string, ...dependsOn: string[]) => ({ key, dependsOn });

test("accepts a task graph in any order and refuses one that cannot finish", () => {
	expect(
		taskGraphError([task("c", "a", "b"), task("b", "a"), task("a")]),
	).toBeNull();
	expect(taskGraphError([task("a"), task("a")])).toContain("same key");
	expect(taskGraphError([task("a", "z")])).toContain("depends on z");
	expect(taskGraphError([task("a"), task("b", "c"), task("c", "b")])).toBe(
		"These tasks wait for each other: b, c.",
	);
});
