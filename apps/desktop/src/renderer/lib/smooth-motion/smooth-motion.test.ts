import { expect, test } from "bun:test";
import { glideStart } from "./smooth-motion";

const from = { left: 100, top: 200, width: 720, height: 130 };
const to = { left: 40, top: 700, width: 1024, height: 118 };

test("a glide starts exactly over the earlier place", () => {
	expect(glideStart(from, to, "move")).toEqual({
		transform: "translate(60px, -500px)",
	});
	expect(glideStart(from, to, "resize")).toEqual({
		transform: "translate(60px, -500px)",
		width: "720px",
		height: "130px",
	});
});

test("a scaled glide starts at the earlier size", () => {
	expect(
		glideStart({ ...from, width: 30 }, { ...to, width: 15 }, "scale"),
	).toEqual({ transform: "translate(60px, -500px) scale(2)" });
});
