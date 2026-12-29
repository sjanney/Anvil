import { expect, test } from "bun:test";
import { siteProblems } from "./check-site.ts";

const versions = ["2.0.32", "2.0.31"];
const built = new Map([["releases.html", '<section id="v2-0-32">']]);

test("a version that the website shows has no problems", () => {
	expect(siteProblems("2.0.32", { versions, pages: built })).toEqual([]);
});

test("finds a version without an entry", () => {
	expect(siteProblems("2.0.33", { versions, pages: built })).toEqual([
		"apps/anvil-site/releases.ts has no entry for 2.0.33",
	]);
});

test("finds an entry that is not first, and a page that was not built again", () => {
	expect(siteProblems("2.0.31", { versions, pages: built })).toEqual([
		"2.0.31 is not the first entry in releases.ts",
		"releases.html does not show 2.0.31. Run bun apps/anvil-site/build.ts",
	]);
});
