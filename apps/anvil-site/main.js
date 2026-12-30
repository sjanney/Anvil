function setUpClip(clip) {
	const video = clip.querySelector("video");
	const toggle = clip.querySelector(".video-toggle");
	let pausedByUser = matchMedia("(prefers-reduced-motion: reduce)").matches;

	const show = () => {
		toggle.classList.toggle("is-playing", !video.paused);
		toggle.setAttribute(
			"aria-label",
			video.paused ? "Play the clip" : "Pause the clip",
		);
	};
	const play = () => video.play().catch(show);
	// A clip that starts while its window still moves in makes both stutter.
	const settled = () =>
		Promise.allSettled(
			(video.closest(".workbench-window, .window") ?? video)
				.getAnimations()
				.map((animation) => animation.finished),
		);
	let isInView = false;

	video.addEventListener("play", show);
	video.addEventListener("pause", show);
	toggle.addEventListener("click", () => {
		pausedByUser = !video.paused;
		if (video.paused) play();
		else video.pause();
	});
	new IntersectionObserver(
		async ([entry]) => {
			isInView = entry.isIntersecting;
			if (!isInView) return video.pause();
			await settled();
			if (isInView && !pausedByUser) play();
		},
		{ threshold: 0.35 },
	).observe(video);
	toggle.hidden = false;
}

function nameDownload(link) {
	const { userAgent, maxTouchPoints } = navigator;
	const label = link.querySelector("span");
	if (/Macintosh/.test(userAgent) && maxTouchPoints === 0) {
		label.textContent = "Download for Mac";
	} else if (/Linux x86_64/.test(userAgent)) {
		label.textContent = "Download for Linux";
	}
}

for (const clip of document.querySelectorAll(".clip")) setUpClip(clip);
const download = document.querySelector("[data-download]");
if (download) nameDownload(download);

// A link to a part of this page leaves the menu open.
const menu = document.querySelector(".site-menu");
menu?.addEventListener("click", (event) => {
	if (event.target.closest("a")) menu.open = false;
});

const MOVING = [
	".agent-list li",
	".feature-copy",
	".stage .window",
	".example > *",
	".section h2",
	".card",
	".platform-tile",
	".closing h2",
	".extras li",
	".download-notes div",
	".question",
	".post-section > *",
	".post-part",
	".made-shot",
	".post-card",
].join(",");
const DRAWN = ".chart, .report";
const DRAWN_MARKS = ".plot i:not(.rule), .bar, .report li";
const STEP_MS = 70;

const DECODE_LIMIT_MS = 300;

/** A picture that is still decoding would drop frames as it moves in. */
function picturesReady(target) {
	const pictures = [...target.querySelectorAll("img")].map((image) =>
		image.decode().catch(() => {}),
	);
	if (pictures.length === 0) return null;
	const limit = new Promise((done) => setTimeout(done, DECODE_LIMIT_MS));
	return Promise.race([Promise.all(pictures), limit]);
}

/** Hides what is below the window, then shows each part as it scrolls in. */
function setUpReveal() {
	const observer = new IntersectionObserver(
		(entries) => {
			let step = 0;
			for (const { boundingClientRect, isIntersecting, target } of entries) {
				if (!isIntersecting) continue;
				target.style.setProperty("--delay", `${step * STEP_MS}ms`);
				const show = () => target.classList.replace("will-show", "is-shown");
				const ready = picturesReady(target);
				if (ready) ready.then(show);
				else show();
				observer.unobserve(target);
				// After a jump, parts above the window must not delay the visible ones.
				if (boundingClientRect.bottom > 0) step += 1;
			}
		},
		// Parts above the window count as seen, for a link into the page.
		{ rootMargin: "100000px 0px -12% 0px" },
	);
	// Read every place before the first change, so the page is laid out once.
	const below = [...document.querySelectorAll(`${MOVING}, ${DRAWN}`)].filter(
		(item) => item.getBoundingClientRect().top >= innerHeight,
	);
	for (const item of below) {
		if (item.matches(DRAWN)) {
			const marks = item.querySelectorAll(DRAWN_MARKS);
			const gap = Math.min(STEP_MS, 900 / marks.length);
			for (const [index, mark] of marks.entries()) {
				mark.style.setProperty("--delay", `${Math.round(index * gap)}ms`);
			}
		}
		item.classList.add("will-show");
		observer.observe(item);
	}
}

/** Sparks from the furnace in the painting. CSS moves them while the forge is lit. */
function addSparks(forge) {
	const sparks = document.createElement("div");
	sparks.className = "sparks";
	sparks.setAttribute("aria-hidden", "true");
	for (let index = 0; index < 16; index += 1) {
		const spark = document.createElement("i");
		const between = (from, to) => from + Math.random() * (to - from);
		const values = {
			"--x": `${between(2, 15)}%`,
			"--y": `${between(48, 70)}%`,
			"--size": `${between(2, 4.5)}px`,
			"--drift": `${between(-50, 90)}px`,
			"--rise": `${between(-420, -180)}px`,
			"--time": `${between(3, 7)}s`,
			"--start": `${between(-7, 0)}s`,
		};
		for (const [name, value] of Object.entries(values)) {
			spark.style.setProperty(name, value);
		}
		sparks.append(spark);
	}
	forge.prepend(sparks);
}

if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
	setUpReveal();
	const forgeInView = new IntersectionObserver((entries) => {
		for (const { isIntersecting, target } of entries) {
			target.classList.toggle("is-lit", isIntersecting);
		}
	});
	for (const forge of document.querySelectorAll(".forge")) {
		addSparks(forge);
		forgeInView.observe(forge);
	}
}
