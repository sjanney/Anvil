const REVEAL_LINE = 0.75;
const STATES = [
	["is-done", "done"],
	["is-started", "in progress"],
	["is-planned", "planned"],
];

/** Counts the goals of each milestone, so the overview never needs an update. */
function addMeters(overview) {
	for (const link of overview.querySelectorAll("a")) {
		const goals = [
			...document.querySelectorAll(`${link.getAttribute("href")} .goal`),
		];
		if (goals.length === 0) continue;
		const meter = document.createElement("i");
		meter.className = "meter";
		meter.setAttribute("aria-hidden", "true");
		const counts = [];
		for (const [state, label] of STATES) {
			const count = goals.filter((goal) =>
				goal.classList.contains(state),
			).length;
			if (count > 0) counts.push(`${count} ${label}`);
			for (let index = 0; index < count; index += 1) {
				const part = document.createElement("i");
				part.className = state;
				part.style.setProperty("--index", meter.childElementCount);
				meter.append(part);
			}
		}
		const text = document.createElement("span");
		text.className = "meter-text";
		text.textContent = counts.join(", ");
		link.append(meter, text);
	}
}

/** Draws the line on scroll, with a hot tip where it ends. */
function setUpTimeline(timeline) {
	const cover = timeline.querySelector(".timeline-cover");
	const ember = document.createElement("div");
	ember.className = "ember";
	ember.setAttribute("aria-hidden", "true");
	timeline.append(ember);
	let frame = 0;

	const draw = () => {
		frame = 0;
		const { top, height } = timeline.getBoundingClientRect();
		const drawn = Math.min(
			1,
			Math.max(0, (innerHeight * REVEAL_LINE - top) / height),
		);
		cover.style.transform = `scaleY(${1 - drawn})`;
		ember.style.transform = `translateY(${drawn * height}px)`;
		ember.classList.toggle("is-hot", drawn > 0 && drawn < 1);
	};
	const requestDraw = () => {
		if (frame === 0) frame = requestAnimationFrame(draw);
	};
	const observer = new IntersectionObserver(
		(entries) => {
			for (const { isIntersecting, target } of entries) {
				if (!isIntersecting) continue;
				target.classList.add("is-seen");
				observer.unobserve(target);
			}
		},
		{ rootMargin: `100000px 0px -${(1 - REVEAL_LINE) * 100}% 0px` },
	);

	timeline.classList.add("is-animated");
	for (const item of timeline.querySelectorAll("[data-reveal]")) {
		observer.observe(item);
	}
	addEventListener("scroll", requestDraw, { passive: true });
	addEventListener("resize", requestDraw);
	draw();
}

addMeters(document.querySelector(".overview"));
if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
	setUpTimeline(document.querySelector(".timeline"));
}
