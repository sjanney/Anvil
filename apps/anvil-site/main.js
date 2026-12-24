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

	video.addEventListener("play", show);
	video.addEventListener("pause", show);
	toggle.addEventListener("click", () => {
		pausedByUser = !video.paused;
		if (video.paused) play();
		else video.pause();
	});
	new IntersectionObserver(
		([entry]) => {
			if (!entry.isIntersecting) video.pause();
			else if (!pausedByUser) play();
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
