const MOST_RESULTS = 8;
const SNIPPET = 120;

/* Copy buttons */

function addCopy(block) {
	const box = document.createElement("div");
	box.className = "copy-box";
	const button = document.createElement("button");
	button.type = "button";
	button.className = "copy";
	button.textContent = "Copy";
	button.addEventListener("click", async () => {
		try {
			await navigator.clipboard.writeText(block.textContent.trimEnd());
			button.textContent = "Copied";
		} catch {
			button.textContent = "Not copied";
		}
		setTimeout(() => {
			button.textContent = "Copy";
		}, 1600);
	});
	block.replaceWith(box);
	box.append(block, button);
}

// A block that shows output isn't something to run.
for (const block of document.querySelectorAll(".prose pre.command")) {
	const isOutput = block.querySelector(".language-text");
	if (navigator.clipboard && !isOutput) addCopy(block);
}

/* Pictures open in full size. Without this script, the link opens the file. */

function openPicture(link) {
	const image = link.querySelector("img");
	const dialog = document.createElement("dialog");
	dialog.className = "lightbox";
	dialog.setAttribute("aria-label", image.alt);
	const large = new Image(image.width, image.height);
	large.src = link.href;
	large.alt = image.alt;
	const close = document.createElement("button");
	close.type = "button";
	close.className = "button button-small button-primary";
	close.textContent = "Close";
	dialog.append(large, close);
	dialog.addEventListener("click", () => dialog.close());
	dialog.addEventListener("close", () => dialog.remove());
	document.body.append(dialog);
	dialog.showModal();
}

for (const link of document.querySelectorAll(".zoom")) {
	link.addEventListener("click", (event) => {
		if (event.metaKey || event.ctrlKey || event.shiftKey) return;
		event.preventDefault();
		openPicture(link);
	});
}

/* The part of the page that you read is marked in "On this page". */

function followHeadings(contents) {
	const links = new Map();
	for (const link of contents.querySelectorAll("a")) {
		const heading = document.getElementById(link.hash.slice(1));
		if (heading) links.set(heading, link);
	}
	const headings = [...links.keys()];
	let marked;
	const mark = () => {
		const isEnd =
			innerHeight + scrollY >= document.documentElement.scrollHeight - 4;
		const passed = headings.filter(
			(heading) => heading.getBoundingClientRect().top < innerHeight * 0.3,
		);
		const current = isEnd ? headings.at(-1) : (passed.at(-1) ?? headings[0]);
		if (current === marked) return;
		links.get(marked)?.removeAttribute("aria-current");
		links.get(current).setAttribute("aria-current", "true");
		marked = current;
	};
	new IntersectionObserver(mark, {
		rootMargin: "0px 0px -70% 0px",
	}).observe(headings[0]);
	addEventListener("scroll", mark, { passive: true });
	mark();
}

const contents = document.querySelector(".docs-contents");
if (contents) followHeadings(contents);

/* Search */

function scoreOf(entry, words) {
	const title = `${entry.page} ${entry.heading}`.toLowerCase();
	const text = entry.text.toLowerCase();
	let score = entry.heading ? 0 : 1;
	for (const word of words) {
		if (title.includes(word)) score += title.startsWith(word) ? 14 : 10;
		else if (text.includes(word)) score += 1;
		else return 0;
	}
	return score;
}

function snippetOf(text, words) {
	const found = Math.max(0, text.toLowerCase().indexOf(words[0]));
	const start = found < 40 ? 0 : text.indexOf(" ", found - 40) + 1;
	const isCut = start + SNIPPET < text.length;
	const end = isCut ? text.lastIndexOf(" ", start + SNIPPET) : text.length;
	return `${start ? "… " : ""}${text.slice(start, end)}${isCut ? " …" : ""}`;
}

function resultItem(entry, words) {
	const item = document.createElement("li");
	const link = document.createElement("a");
	const title = document.createElement("b");
	const snippet = document.createElement("span");
	link.href = entry.href;
	title.textContent = entry.heading
		? `${entry.page}: ${entry.heading}`
		: entry.page;
	snippet.textContent = snippetOf(entry.text, words);
	link.append(title, snippet);
	item.append(link);
	return item;
}

function setUpSearch(search) {
	const input = search.querySelector("input");
	const list = search.querySelector("ul");
	const status = search.querySelector("[aria-live]");
	let entries;
	const load = () => {
		entries ??= fetch("search.json")
			.then((response) => response.json())
			.catch(() => {
				entries = undefined;
				return [];
			});
		return entries;
	};
	const hide = () => {
		list.hidden = true;
		status.textContent = "";
	};
	const show = async () => {
		const query = input.value.trim().toLowerCase();
		if (query.length < 2) return hide();
		const words = query.split(/\s+/);
		const found = (await load())
			.map((entry) => ({ entry, score: scoreOf(entry, words) }))
			.filter(({ score }) => score > 0)
			.sort((first, second) => second.score - first.score)
			.slice(0, MOST_RESULTS);
		if (input.value.trim().toLowerCase() !== query) return;
		list.replaceChildren(...found.map(({ entry }) => resultItem(entry, words)));
		if (!found.length) {
			const none = document.createElement("li");
			none.className = "muted";
			none.textContent = "Nothing found. Try another word.";
			list.append(none);
		}
		list.hidden = false;
		status.textContent = `${found.length} results`;
	};
	input.addEventListener("focus", load);
	input.addEventListener("input", show);
	search.addEventListener("focusin", (event) => {
		if (event.target === input && input.value) show();
	});
	search.addEventListener("focusout", (event) => {
		if (!search.contains(event.relatedTarget)) hide();
	});
	list.addEventListener("click", (event) => {
		if (event.target.closest("a")) hide();
	});
	search.addEventListener("keydown", (event) => {
		const links = [...list.querySelectorAll("a")];
		const index = links.indexOf(document.activeElement);
		if (event.key === "Escape") {
			hide();
			input.blur();
		} else if (event.key === "ArrowDown") {
			event.preventDefault();
			links[Math.min(index + 1, links.length - 1)]?.focus();
		} else if (event.key === "ArrowUp" && index >= 0) {
			event.preventDefault();
			(links[index - 1] ?? input).focus();
		} else if (event.key === "Enter" && event.target === input) {
			links[0]?.click();
		}
	});
	document.addEventListener("keydown", (event) => {
		const isTyping = event.target.closest?.("input, textarea, dialog");
		if (event.key !== "/" || isTyping || event.metaKey || event.ctrlKey) return;
		event.preventDefault();
		input.focus();
	});
	search.hidden = false;
}

const search = document.querySelector(".docs-search");
if (search) setUpSearch(search);
