const SVG_NS = "http://www.w3.org/2000/svg";

function createSvgElement(tagName: string, attrs: Record<string, string>): SVGElement {
	const element = document.createElementNS(SVG_NS, tagName) as SVGElement;
	for (const [key, value] of Object.entries(attrs)) {
		element.setAttribute(key, value);
	}
	return element;
}

function appendSvgElement(parent: Element, tagName: string, attrs: Record<string, string>): SVGElement {
	const element = createSvgElement(tagName, attrs);
	parent.appendChild(element);
	return element;
}

export function createBrandLogoSvg(): SVGSVGElement {
	const svg = createSvgElement("svg", {
		xmlns: SVG_NS,
		viewBox: "0 0 256 256",
		role: "img",
		"aria-label": "Device Extensions Switcher logo",
	}) as SVGSVGElement;

	appendSvgElement(svg, "circle", {
		cx: "128",
		cy: "128",
		r: "120",
		fill: "none",
		stroke: "#000",
		"stroke-width": "6",
	});

	appendSvgElement(svg, "path", {
		d: "m128 8a120 120 0 0 0 0 240 60 60 0 0 1 0-120 60 60 0 0 0 0-120z",
		fill: "#fff",
	});

	appendSvgElement(svg, "path", {
		d: "m128 8a120 120 0 0 1 0 240 60 60 0 0 1 0-120 60 60 0 0 0 0-120z",
	});

	appendSvgElement(svg, "rect", {
		x: "70",
		y: "50",
		width: "60",
		height: "40",
		rx: "4",
	});

	appendSvgElement(svg, "rect", {
		x: "95",
		y: "92",
		width: "10",
		height: "8",
	});

	appendSvgElement(svg, "rect", {
		x: "140",
		y: "150",
		width: "36",
		height: "60",
		rx: "6",
		fill: "#fff",
		stroke: "#000",
		"stroke-width": "2",
	});

	appendSvgElement(svg, "circle", {
		cx: "158",
		cy: "204",
		r: "3",
	});

	return svg;
}
