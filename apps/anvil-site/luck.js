const BINS = 40;
const FALSE_WINS = 0.05;

const mean = (values) =>
	values.reduce((sum, value) => sum + value, 0) / values.length;

/** Student's t for a one-sided chance, like `criticalT` in `packages/anvil-core`. */
function criticalT(freedom, chance) {
	const steps = 2000;
	const step = Math.PI / 2 / steps;
	const slices = Array.from(
		{ length: steps },
		(_, index) => Math.sin((index + 0.5) * step) ** (freedom - 1),
	);
	const wanted = 2 * chance * slices.reduce((sum, slice) => sum + slice);
	let tail = 0;
	let index = 0;
	while (tail + slices[index] < wanted) tail += slices[index++];
	const angle = (index + (wanted - tail) / slices[index]) * step;
	return Math.sqrt(freedom) / Math.tan(angle);
}

/** Welch's t-test for one try, the rule that Anvil uses in experiments. */
function isProvenLower(idea, baseline) {
	const error = (values) => {
		const middle = mean(values);
		const squares = values.reduce(
			(sum, value) => sum + (value - middle) ** 2,
			0,
		);
		return squares / (values.length - 1) / values.length;
	};
	const a = error(idea);
	const b = error(baseline);
	const freedom =
		(a + b) ** 2 /
		(a ** 2 / (idea.length - 1) + b ** 2 / (baseline.length - 1));
	const margin = criticalT(freedom, FALSE_WINS) * Math.sqrt(a + b);
	return mean(baseline) - mean(idea) > margin;
}

function drawDots(plot, scores) {
	const low = Math.min(...scores);
	const width = Math.max(...scores) - low;
	const heights = new Array(BINS).fill(0);
	return scores.map((score) => {
		const bin = Math.min(BINS - 1, Math.floor(((score - low) / width) * BINS));
		const dot = document.createElement("i");
		dot.style.setProperty("--column", bin / (BINS - 1));
		dot.style.setProperty("--row", heights[bin]);
		heights[bin] += 1;
		plot.append(dot);
		return dot;
	});
}

function setUpLuck(section, scores) {
	const dots = drawDots(section.querySelector(".luck-plot"), scores);
	const axis = section.querySelector(".luck-axis");
	for (const end of [Math.min(...scores), Math.max(...scores)]) {
		const label = document.createElement("span");
		label.textContent = end.toFixed(3);
		axis.append(label);
	}
	const spoken = section.querySelector("[aria-live]");
	const buttons = section.querySelectorAll("[data-try]");
	const rules = ["one", "seeds"].map((name) => {
		const row = section.querySelector(`[data-rule="${name}"]`);
		return {
			wins: 0,
			verdict: row.querySelector(".luck-verdict"),
			bar: row.querySelector(".luck-bar i"),
			count: row.querySelector(".luck-count"),
		};
	});
	let tries = 0;
	let picked = [];

	const tryIdea = () => {
		const runs = new Set();
		while (runs.size < 6) runs.add(Math.floor(Math.random() * scores.length));
		picked = [...runs];
		const [baseline, idea] = [picked.slice(0, 3), picked.slice(3)].map((side) =>
			side.map((run) => scores[run]),
		);
		tries += 1;
		const gap = baseline[0] - idea[0];
		const isProven = isProvenLower(idea, baseline);
		if (gap > 0) rules[0].wins += 1;
		if (isProven) rules[1].wins += 1;
		return [
			gap > 0
				? `Looks better by ${gap.toFixed(4)}`
				: `Looks worse by ${(-gap).toFixed(4)}`,
			isProven ? "Better, and wrong this time" : "Not proven",
		];
	};
	const show = (verdicts) => {
		for (const dot of dots) dot.className = "";
		for (const [index, run] of picked.entries()) {
			dots[run].className = index < 3 ? "is-baseline" : "is-idea";
			dots[run].classList.toggle("is-first", index % 3 === 0);
		}
		for (const [index, rule] of rules.entries()) {
			rule.verdict.textContent = verdicts[index];
			rule.bar.style.transform = `scaleX(${rule.wins / tries})`;
			rule.count.textContent = `Fooled ${rule.wins} of ${tries} times`;
		}
	};
	const speak = () => {
		spoken.textContent = `After ${tries} tries, one run each was fooled ${rules[0].wins} times. Three seeds and Anvil's rule were fooled ${rules[1].wins} times.`;
	};

	const isStill = matchMedia("(prefers-reduced-motion: reduce)").matches;
	for (const button of buttons) {
		button.addEventListener("click", () => {
			let left = Number(button.dataset.try);
			for (const each of buttons) each.disabled = true;
			section.classList.toggle("is-running", left > 1);
			const next = () => {
				let verdicts = [];
				// Two tries in each frame, so that 100 take about a second.
				const now = isStill ? left : Math.min(left, 2);
				for (let index = 0; index < now; index += 1) verdicts = tryIdea();
				left -= now;
				show(verdicts);
				if (left > 0) return requestAnimationFrame(next);
				for (const each of buttons) each.disabled = false;
				section.classList.remove("is-running");
				speak();
			};
			next();
		});
	}
	section.hidden = false;
}

const luck = document.querySelector(".luck");
fetch("blog/data/seeds.csv")
	.then((response) => (response.ok ? response.text() : Promise.reject()))
	.then((csv) => {
		const rows = csv.split("\n").filter((row) => row.startsWith("baseline,"));
		setUpLuck(
			luck,
			rows.map((row) => Number(row.split(",")[2])),
		);
	})
	.catch(() => luck.remove());
