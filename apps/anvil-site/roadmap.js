const REVEAL_LINE = 0.75;

function setUpTimeline(timeline) {
	const cover = timeline.querySelector(".timeline-cover");
	let frame = 0;

	const draw = () => {
		frame = 0;
		const { top, height } = timeline.getBoundingClientRect();
		const drawn = (innerHeight * REVEAL_LINE - top) / height;
		cover.style.transform = `scaleY(${1 - Math.min(1, Math.max(0, drawn))})`;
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

if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
	setUpTimeline(document.querySelector(".timeline"));
}
