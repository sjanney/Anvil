import { expect, test } from "bun:test";
import { parseThemeConfigFile } from "../import";
import { anvilDarkThemes } from "./index";

function luminance(color: string) {
	const [red = 0, green = 0, blue = 0] = [1, 3, 5].map((at) => {
		const value = Number.parseInt(color.slice(at, at + 2), 16) / 255;
		return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrast(first: string, second: string) {
	const [dark = 0, light = 0] = [luminance(first), luminance(second)].sort(
		(a, b) => a - b,
	);
	return (light + 0.05) / (dark + 0.05);
}

test("text and curves are readable in each theme", () => {
	const faint = anvilDarkThemes.flatMap(({ id, ui }) => {
		const pairs = [
			...[ui.background, ui.card, ui.popover, ui.sidebar].flatMap((behind) => [
				{ color: ui.foreground, behind, least: 4.5 },
				{ color: ui.mutedForeground, behind, least: 4.5 },
			]),
			{ color: ui.destructive, behind: ui.background, least: 4 },
			...[
				...[ui.chart1, ui.chart2, ui.chart3, ui.chart4, ui.chart5],
				...[ui.success ?? "", ui.warning ?? ""],
			].map((color) => ({ color, behind: ui.card, least: 3 })),
		];
		return pairs
			.filter(({ color, behind, least }) => !(contrast(color, behind) >= least))
			.map(({ color, behind }) => `${id}: ${color} on ${behind}`);
	});
	expect(faint).toEqual([]);
	for (const { ui } of anvilDarkThemes)
		expect(contrast(ui.foreground, ui.background)).toBeGreaterThan(
			contrast(ui.mutedForeground, ui.background) + 1,
		);
});

test("a person can still import their own theme with one of these names", () => {
	const themes = anvilDarkThemes.map(({ name }) => ({ name, type: "dark" }));
	const result = parseThemeConfigFile(JSON.stringify({ themes }));
	expect(result.ok && result.themes.map(({ name }) => name)).toEqual(
		anvilDarkThemes.map(({ name }) => name),
	);
});
