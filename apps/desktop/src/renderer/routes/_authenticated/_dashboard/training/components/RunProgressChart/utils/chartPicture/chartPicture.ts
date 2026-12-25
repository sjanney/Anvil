const SVG = "http://www.w3.org/2000/svg";
const PADDING = 16;
const TITLE_HEIGHT = 28;
const LEGEND_ROW = 20;
const SCALE = 2;
/** What the page's style sheets decide, and a picture cannot look up. */
const STYLES = [
	"fill",
	"fill-opacity",
	"stroke",
	"stroke-dasharray",
	"stroke-opacity",
	"stroke-width",
	"font-family",
	"font-size",
	"text-anchor",
	"visibility",
	"display",
];

interface ChartPicture {
	title: string;
	background: string;
	color: string;
	legend: { name: string; color: string; dash?: string }[];
}

/** Draws the chart on the page as a PNG, with its title and the names of its curves. */
export async function chartPicture(
	chart: SVGSVGElement,
	{ title, background, color, legend }: ChartPicture,
): Promise<Blob> {
	const { width, height } = chart.getBoundingClientRect();
	const font = getComputedStyle(chart).fontFamily;
	const element = (name: string, attributes: Record<string, unknown>) => {
		const created = document.createElementNS(SVG, name);
		for (const [key, value] of Object.entries(attributes))
			if (value !== undefined) created.setAttribute(key, String(value));
		return created;
	};
	const text = (content: string, attributes: Record<string, unknown>) => {
		const created = element("text", {
			fill: color,
			"font-family": font,
			...attributes,
		});
		created.textContent = content;
		return created;
	};
	const total = {
		width: width + 2 * PADDING,
		height: height + TITLE_HEIGHT + legend.length * LEGEND_ROW + 2 * PADDING,
	};
	const picture = element("svg", total);
	picture.append(
		element("rect", { ...total, fill: background }),
		text(title, {
			x: PADDING,
			y: PADDING + 14,
			"font-size": 14,
			"font-weight": 600,
		}),
	);
	const copy = withStyles(chart);
	copy.setAttribute("x", String(PADDING));
	copy.setAttribute("y", String(PADDING + TITLE_HEIGHT));
	copy.setAttribute("width", String(width));
	copy.setAttribute("height", String(height));
	picture.append(copy);
	for (const [index, { name, color: stroke, dash }] of legend.entries()) {
		const y = PADDING + TITLE_HEIGHT + height + (index + 0.7) * LEGEND_ROW;
		const line = element("line", {
			x1: PADDING,
			x2: PADDING + 24,
			y1: y - 4,
			y2: y - 4,
			"stroke-width": 2,
			"stroke-dasharray": dash,
		});
		line.style.stroke = resolved(stroke, chart);
		picture.append(line, text(name, { x: PADDING + 32, y, "font-size": 12 }));
	}

	const image = new Image();
	image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
		new XMLSerializer().serializeToString(picture),
	)}`;
	await image.decode();
	const canvas = document.createElement("canvas");
	canvas.width = Math.ceil(total.width * SCALE);
	canvas.height = Math.ceil(total.height * SCALE);
	const context = canvas.getContext("2d");
	if (!context) throw new Error("The picture could not be drawn.");
	context.drawImage(image, 0, 0, canvas.width, canvas.height);
	return new Promise((resolve, reject) =>
		canvas.toBlob(
			(blob) =>
				blob ? resolve(blob) : reject(new Error("The picture is empty.")),
			"image/png",
		),
	);
}

function withStyles(chart: SVGSVGElement) {
	const copy = chart.cloneNode(true) as SVGSVGElement;
	const copies = [copy, ...copy.querySelectorAll<SVGElement>("*")];
	const originals = [chart, ...chart.querySelectorAll<SVGElement>("*")];
	for (const [index, original] of originals.entries()) {
		const style = getComputedStyle(original);
		const target = copies[index];
		if (!target) continue;
		target.removeAttribute("class");
		for (const name of STYLES)
			target.style.setProperty(name, style.getPropertyValue(name));
	}
	return copy;
}

/** The value of a color such as `var(--chart-1)`, which only the page knows. */
function resolved(color: string, near: Element) {
	const probe = document.createElement("span");
	probe.style.color = color;
	near.parentElement?.append(probe);
	const value = getComputedStyle(probe).color;
	probe.remove();
	return value;
}
