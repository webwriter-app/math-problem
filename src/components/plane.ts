import { svg, type SVGTemplateResult } from "lit";
import { formatNumber } from "../model/numbers";

export type Bounds = { xMin: number; xMax: number; yMin: number; yMax: number; xStep: number; yStep: number };

const WIDTH = 480;
const MIN_WIDTH = 240;
const PAD = 28;

/**
 * Reports the width at which an element is drawn. Figures lay themselves out at that width instead of scaling
 * a fixed drawing down, so that their labels and handles keep their size on narrow screens.
 */
export class DrawnWidth {
	#observer: ResizeObserver;
	#element: Element | undefined;
	#width = 0;
	#frame = 0;

	constructor(onChange: (width: number) => void) {
		this.#observer = new ResizeObserver(entries => {
			const width = Math.round(entries.at(-1)?.contentRect.width ?? 0);
			// Only the width counts: the new layout changes the height. It renders in the next frame, outside
			// this observation, so that the observer does not report a loop.
			if (width <= 0 || width === this.#width) return;
			this.#width = width;
			cancelAnimationFrame(this.#frame);
			this.#frame = requestAnimationFrame(() => onChange(width));
		});
	}

	observe(element: Element | undefined) {
		if (element === this.#element) return;
		this.#observer.disconnect();
		this.#element = element;
		this.#width = 0;
		if (element) this.#observer.observe(element);
	}

	disconnect() {
		this.#observer.disconnect();
		cancelAnimationFrame(this.#frame);
		this.#element = undefined;
	}
}

/** The mapping between plane coordinates and SVG pixels of a coordinate plane, and its grid and axes. */
export class PlaneView {
	readonly width: number;
	readonly height: number;
	readonly bounds: Bounds;

	/** `width` is the drawn width in pixels, at most 480. */
	constructor(bounds: Bounds, width = WIDTH) {
		this.width = Math.round(Math.min(WIDTH, Math.max(MIN_WIDTH, Number.isFinite(width) ? width : WIDTH)));
		const xMin = Number.isFinite(bounds.xMin) ? bounds.xMin : -5;
		let xMax = Number.isFinite(bounds.xMax) ? bounds.xMax : 5;
		const yMin = Number.isFinite(bounds.yMin) ? bounds.yMin : -5;
		let yMax = Number.isFinite(bounds.yMax) ? bounds.yMax : 5;
		if (xMax <= xMin) xMax = xMin + 10;
		if (yMax <= yMin) yMax = yMin + 10;
		const xStep = bounds.xStep > 0 && (xMax - xMin) / bounds.xStep <= 200 ? bounds.xStep : niceStep(xMax - xMin);
		const yStep = bounds.yStep > 0 && (yMax - yMin) / bounds.yStep <= 200 ? bounds.yStep : niceStep(yMax - yMin);
		this.bounds = { xMin, xMax, yMin, yMax, xStep, yStep };
		// Equal units on both axes where the ranges allow, within sensible proportions.
		const inner = this.width - 2 * PAD;
		const ratio = (yMax - yMin) / (xMax - xMin);
		this.height = Math.round(Math.min(Math.max(inner * ratio, inner * 0.45), inner * 1.25) + 2 * PAD);
	}

	px(x: number) {
		const { xMin, xMax } = this.bounds;
		return PAD + ((x - xMin) / (xMax - xMin)) * (this.width - 2 * PAD);
	}

	py(y: number) {
		const { yMin, yMax } = this.bounds;
		return this.height - PAD - ((y - yMin) / (yMax - yMin)) * (this.height - 2 * PAD);
	}

	/** Plane coordinates of an SVG pixel. */
	fromPixel(px: number, py: number) {
		const { xMin, xMax, yMin, yMax } = this.bounds;
		return {
			x: xMin + ((px - PAD) / (this.width - 2 * PAD)) * (xMax - xMin),
			y: yMin + ((this.height - PAD - py) / (this.height - 2 * PAD)) * (yMax - yMin),
		};
	}

	/** Plane coordinates of a pointer event over the SVG element. */
	fromEvent(event: PointerEvent | MouseEvent, element: SVGSVGElement) {
		const matrix = element.getScreenCTM();
		if (!matrix) return this.fromPixel(0, 0);
		const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
		return this.fromPixel(point.x, point.y);
	}

	contains(x: number, y: number) {
		const { xMin, xMax, yMin, yMax } = this.bounds;
		return x >= xMin && x <= xMax && y >= yMin && y <= yMax;
	}

	clamp(x: number, y: number) {
		const { xMin, xMax, yMin, yMax } = this.bounds;
		return { x: Math.min(xMax, Math.max(xMin, x)), y: Math.min(yMax, Math.max(yMin, y)) };
	}

	/** Grid lines, axes with arrows, tick labels and axis names. */
	grid(xLabel: string, yLabel: string, locale: string): SVGTemplateResult {
		const { xMin, xMax, yMin, yMax, xStep, yStep } = this.bounds;
		const xs = ticks(xMin, xMax, xStep);
		const ys = ticks(yMin, yMax, yStep);
		// Labels at every tick where they fit, otherwise at every second, fifth or tenth.
		const xEvery = labelEvery((this.width - 2 * PAD) / Math.max(1, xs.length - 1), 26);
		const yEvery = labelEvery((this.height - 2 * PAD) / Math.max(1, ys.length - 1), 18);
		const axisY = yMin <= 0 && yMax >= 0 ? this.py(0) : this.py(yMin);
		const axisX = xMin <= 0 && xMax >= 0 ? this.px(0) : this.px(xMin);
		const left = this.px(xMin);
		const right = this.px(xMax);
		const top = this.py(yMax);
		const bottom = this.py(yMin);
		return svg`
			<g class="grid" aria-hidden="true">
				${xs.map(x => svg`<line x1=${this.px(x)} x2=${this.px(x)} y1=${top} y2=${bottom}></line>`)}
				${ys.map(y => svg`<line x1=${left} x2=${right} y1=${this.py(y)} y2=${this.py(y)}></line>`)}
			</g>
			<g class="axes" aria-hidden="true">
				<line x1=${left - 6} x2=${right + 10} y1=${axisY} y2=${axisY}></line>
				<line x1=${axisX} x2=${axisX} y1=${bottom + 6} y2=${top - 10}></line>
				<path d="M ${right + 14} ${axisY} l -8 -4 v 8 z"></path>
				<path d="M ${axisX} ${top - 14} l -4 8 h 8 z"></path>
				${xs.map((x, i) => Math.abs(x) < 1e-9 || i % xEvery ? null : svg`
					<line x1=${this.px(x)} x2=${this.px(x)} y1=${axisY - 3} y2=${axisY + 3}></line>
					<text class="tick" x=${this.px(x)} y=${axisY + 14} text-anchor="middle">${formatNumber(x, locale, 4)}</text>`)}
				${ys.map((y, i) => Math.abs(y) < 1e-9 || i % yEvery ? null : svg`
					<line x1=${axisX - 3} x2=${axisX + 3} y1=${this.py(y)} y2=${this.py(y)}></line>
					<text class="tick" x=${axisX - 6} y=${this.py(y) + 4} text-anchor="end">${formatNumber(y, locale, 4)}</text>`)}
				${xMin < 0 && xMax > 0 && yMin < 0 && yMax > 0 ? svg`<text class="tick" x=${axisX - 6} y=${axisY + 14} text-anchor="end">0</text>` : null}
				<text class="axis-label" x=${right + 12} y=${axisY - 8} text-anchor="end">${xLabel}</text>
				<text class="axis-label" x=${axisX + 8} y=${top - 4}>${yLabel}</text>
			</g>`;
	}

	/** The path of a function graph across the plane, broken where it is undefined or jumps. */
	graphPath(fn: (x: number) => number, samples = 480): string {
		const { xMin, xMax, yMin, yMax } = this.bounds;
		const span = yMax - yMin;
		let path = "";
		let drawing = false;
		let previous: number | undefined;
		for (let i = 0; i <= samples; i++) {
			const x = xMin + ((xMax - xMin) * i) / samples;
			const y = fn(x);
			const visible = Number.isFinite(y) && y > yMin - 4 * span && y < yMax + 4 * span;
			if (!visible || (previous !== undefined && Math.abs(y - previous) > 2 * span)) {
				drawing = false;
				previous = visible ? y : undefined;
				if (!visible) continue;
			}
			path += `${drawing ? "L" : "M"} ${this.px(x).toFixed(2)} ${this.py(y).toFixed(2)} `;
			drawing = true;
			previous = y;
		}
		return path.trim();
	}

	/** A polyline through points in plane coordinates. */
	polyline(points: { x: number; y: number }[]): string {
		return points.map((point, i) => `${i ? "L" : "M"} ${this.px(point.x).toFixed(2)} ${this.py(point.y).toFixed(2)}`).join(" ");
	}

	/** The clip rectangle of the plotting area. */
	get clip() {
		return { x: PAD, y: PAD, width: this.width - 2 * PAD, height: this.height - 2 * PAD };
	}
}

export function ticks(min: number, max: number, step: number): number[] {
	const result: number[] = [];
	const first = Math.ceil(min / step - 1e-9);
	for (let i = first; i * step <= max + 1e-9 && result.length < 500; i++) result.push(Number((i * step).toPrecision(12)));
	return result;
}

function labelEvery(spacing: number, minimum: number) {
	for (const every of [1, 2, 5, 10, 20, 50, 100]) if (spacing * every >= minimum) return every;
	return 200;
}

/** A step of 1, 2 or 5 times a power of ten that gives about ten intervals. */
export function niceStep(range: number): number {
	const raw = range / 10;
	const power = 10 ** Math.floor(Math.log10(raw));
	const scaled = raw / power;
	return (scaled < 1.5 ? 1 : scaled < 3.5 ? 2 : scaled < 7.5 ? 5 : 10) * power;
}

export const planeStyles = `
	.plane {
		display: block;
		inline-size: 100%;
		max-inline-size: var(--plane-width, 480px);
		block-size: auto;
		touch-action: none;
		-webkit-user-select: none;
		user-select: none;
		font-family: var(--ww-font-family, system-ui, sans-serif);
		overflow: visible;
	}

	.plane .grid line {
		stroke: var(--sl-color-neutral-200, #e4e4e7);
		stroke-width: 1;
	}

	.plane .axes line,
	.plane .axes path {
		stroke: var(--sl-color-neutral-700, #3f3f46);
		fill: var(--sl-color-neutral-700, #3f3f46);
		stroke-width: 1.25;
	}

	.plane text {
		fill: var(--sl-color-neutral-700, #3f3f46);
		font-size: 11px;
		stroke: none;
	}

	.plane .axis-label {
		font-size: 13px;
		font-style: italic;
	}

	.plane .graph {
		fill: none;
		stroke-width: 2.25;
		stroke-linejoin: round;
		stroke-linecap: round;
	}

	.plane .graph.solution {
		stroke-dasharray: 6 5;
		stroke: var(--sl-color-success-600, #16a34a);
	}

	.plane .handle {
		cursor: grab;
		outline: none;
	}

	.plane .handle circle.hit {
		fill: transparent;
		stroke: none;
	}

	.plane .handle:focus-visible circle.dot,
	.plane .handle.selected circle.dot {
		stroke: var(--sl-color-primary-300, #7dd3fc);
		stroke-width: 6;
		paint-order: stroke;
	}

	.plane .point circle {
		stroke: var(--sl-color-neutral-0, #fff);
		stroke-width: 1.5;
	}

	.plane .point-label {
		font-size: 12px;
		font-weight: 600;
	}

	.plane .stroke {
		fill: none;
		stroke: var(--sl-color-primary-600, #0284c7);
		stroke-width: 2.5;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.plane.correct {
		--answer-color: var(--sl-color-success-700, #15803d);
	}

	.plane.wrong {
		--answer-color: var(--sl-color-danger-700, #b91c1c);
	}
`;

/** Colors of graphs, in order; the first is the learner's. */
export const GRAPH_COLORS = ["#0369a1", "#b45309", "#7e22ce", "#be123c", "#047857", "#4d7c0f"];
