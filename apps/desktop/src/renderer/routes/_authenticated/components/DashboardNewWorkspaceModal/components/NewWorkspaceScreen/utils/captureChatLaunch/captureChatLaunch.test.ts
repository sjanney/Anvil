import { afterAll, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { captureChatLaunch } from "./captureChatLaunch";

const wasRegistered = GlobalRegistrator.isRegistered;
if (!wasRegistered) GlobalRegistrator.register();
afterAll(() => {
	if (!wasRegistered) GlobalRegistrator.unregister();
});

function page(html: string) {
	const element = document.createElement("div");
	element.innerHTML = html;
	return element;
}

test("the copy leaves out the parts that travel, and the page keeps them", () => {
	const source = page(
		'<i data-start-mark></i><h1>Title</h1><div data-start-composer><p class="prompt-input-editor">Hi</p></div>',
	);
	const copy = captureChatLaunch(source)?.page;
	const visibility = (root: HTMLElement | undefined, part: string) =>
		root?.querySelector<HTMLElement>(part)?.style.visibility;
	expect(visibility(copy, "[data-start-mark]")).toBe("hidden");
	expect(visibility(copy, "[data-start-composer]")).toBe("hidden");
	expect(visibility(copy, "h1")).toBe("");
	expect(visibility(source, "[data-start-composer]")).toBe("");
});

test("a page without a composer has nothing to move", () => {
	expect(captureChatLaunch(page("<h1>Title</h1>"))).toBeNull();
});
