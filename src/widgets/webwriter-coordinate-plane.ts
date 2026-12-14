import { str } from "@lit/localize";
import { registerQuizType } from "@webwriter/tasks/api";
import { css, html, nothing, svg, unsafeCSS, type PropertyValues, type SVGTemplateResult } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { classMap } from "lit/directives/class-map.js";
import { createRef, ref } from "lit/directives/ref.js";
import { name as packageId } from "../../package.json";
import { encryptedProperty } from "../components/encrypted-property";
import { messageFor } from "../components/localization";
import { MathTask, partialOption, passFailOption, selfAssessmentOption, ungradedOption } from "../components/math-task";
import { DrawnWidth, GRAPH_COLORS, labelBox, placeGraphLabels, PlaneView, planeStyles, type Box } from "../components/plane";
import PlaneIcon from "../icons/coordinate-plane.svg";
import { evaluate, functionOf, loadMath, mathReady, tryParseMath } from "../model/expression";
import {
	compareFeatures,
	coverage,
	FEATURES,
	featuresOf,
	lineThrough,
	parabolaThrough,
	sameGraph,
	sample,
	strokeToGraph,
	type Feature,
	type Point,
} from "../model/graph";
import { formatNumber, parseNumber, snap, withinTolerance } from "../model/numbers";
import { finite, isRecord, jsonConverter, pointsOf, solutionJson, solutionText } from "../model/values";

declare global {
	interface HTMLElementTagNameMap {
		"webwriter-coordinate-plane": WebwriterCoordinatePlane;
	}
}

type Msg = { msg: WebwriterCoordinatePlane["msg"] };
type Mode = "display" | "plot" | "read" | "line" | "parabola" | "sliders" | "sketch";
type Parameter = { min: number; max: number; step: number; value: number };
type GraphItem = { expression: string; label?: string };
type LabelledPoint = { x: number; y: number; label?: string };

const MAX_POINTS = 12;

registerQuizType({
	packageId,
	widgetPosition: 20,
	section: "show",
	id: "webwriter-coordinate-plane",
	getName: (locale, translate = messageFor(locale)) => translate("Coordinate plane"),
	icon: PlaneIcon,
	createInstance: () => document.createElement("webwriter-coordinate-plane"),
	applyTo: element => element.setAttribute("mode", "plot"),
	subtypes: [{
		packageId,
		id: "webwriter-function-sketch",
		getName: (locale, translate = messageFor(locale)) => translate("Sketch a graph"),
		icon: PlaneIcon,
		createInstance: () => {
			const element = document.createElement("webwriter-coordinate-plane");
			element.setAttribute("mode", "sketch");
			return element;
		},
		applyTo: element => element.setAttribute("mode", "sketch"),
		matches: element => element.localName === "webwriter-coordinate-plane" && element.getAttribute("mode") === "sketch",
	}],
	matches: element => element.localName === "webwriter-coordinate-plane" && element.getAttribute("mode") !== "display",
});

/** Graphs as authored: strings such as `x^2 - 1` or `f(x) = x^2 - 1`, or objects `{"expression", "label"}`. */
export function graphsOf(value: unknown): GraphItem[] {
	if (!Array.isArray(value)) return typeof value === "string" && value.trim() ? [{ expression: value }] : [];
	return value.flatMap(item => {
		if (typeof item === "string" && item.trim()) return [{ expression: item }];
		if (isRecord(item) && typeof item.expression === "string" && item.expression.trim()) {
			return [{ expression: item.expression, ...(typeof item.label === "string" && item.label ? { label: item.label } : {}) }];
		}
		return [];
	});
}

/** Splits `f(x) = x^2` into the label `f` and the expression `x^2`. */
function splitLabel(item: GraphItem): GraphItem {
	const match = /^\s*([A-Za-z][A-Za-z0-9_']*)\s*\(\s*x\s*\)\s*=(.*)$/.exec(item.expression);
	if (match && match[2].trim()) return { expression: match[2].trim(), label: item.label ?? match[1] };
	const y = /^\s*y\s*=(.*)$/.exec(item.expression);
	return y && y[1].trim() ? { expression: y[1].trim(), label: item.label } : item;
}

/** Sliders as authored: `{"a": {"min": -5, "max": 5, "step": 0.5, "value": 1}}`. */
export function parametersOf(value: unknown): Record<string, Parameter> {
	if (!isRecord(value)) return {};
	const result: Record<string, Parameter> = {};
	for (const [name, spec] of Object.entries(value)) {
		if (!/^[A-Za-z]\w*$/.test(name) || name === "x") continue;
		const raw = isRecord(spec) ? spec : {};
		const min = finite(raw.min, -5);
		const max = Math.max(min + 1e-9, finite(raw.max, 5));
		const step = Math.max(1e-6, finite(raw.step, 0.1));
		const valueOf = finite(raw.value, min);
		result[name] = { min, max, step, value: Math.min(max, Math.max(min, valueOf)) };
	}
	return result;
}

/** Reads one point per line: `A(1|2)`, `A = (1, 2)` or `(1; 2)`. */
function parsePointLines(text: string): LabelledPoint[] {
	return text.split(/\r?\n/).flatMap(line => {
		const match = /^\s*(?:([A-Za-z][\w']*)\s*=?\s*)?\(\s*([^|;,)]+(?:,\d+)?)\s*[|;,]\s*([^)]+?)\s*\)\s*$/.exec(line);
		if (!match) return [];
		const x = parseNumber(match[2]);
		const y = parseNumber(match[3]);
		return x === undefined || y === undefined ? [] : [{ x, y, ...(match[1] ? { label: match[1] } : {}) }];
	});
}

function pointLine(point: LabelledPoint) {
	return `${point.label ?? ""}(${point.x}|${point.y})`;
}

/**
 * A coordinate plane. As a task, learners plot points (`mode="plot"`), read the coordinates of marked points
 * (`read`), place a line (`line`) or a parabola (`parabola`) by dragging two points, set sliders until a graph
 * matches (`sliders`), or sketch a graph that is checked for its key features (`sketch`). With `mode="display"`
 * it is a figure of graphs and points, not a task.
 */
@customElement("webwriter-coordinate-plane")
export class WebwriterCoordinatePlane extends MathTask {
	static styles = [MathTask.styles, unsafeCSS(planeStyles), css`
		.plane-wrap {
			display: grid;
			justify-items: center;
			gap: var(--sl-spacing-x-small, 0.5rem);
		}

		.plane .graph {
			stroke: var(--graph-color);
		}

		.plane .learner {
			--graph-color: var(--answer-color, var(--sl-color-primary-600, #0284c7));
		}

		.plane .learner .dot {
			fill: var(--answer-color, var(--sl-color-primary-600, #0284c7));
		}

		.plane .solution-point .dot {
			fill: var(--sl-color-success-600, #16a34a);
		}

		.controls {
			display: flex;
			flex-wrap: wrap;
			align-items: center;
			justify-content: center;
			gap: var(--sl-spacing-x-small, 0.5rem);
		}

		.sliders {
			display: grid;
			grid-template-columns: auto minmax(8rem, 18rem) 3.5rem;
			align-items: center;
			gap: var(--sl-spacing-2x-small, 0.25rem) var(--sl-spacing-x-small, 0.5rem);

			output {
				font-variant-numeric: tabular-nums;
			}
		}

		.read-fields {
			display: flex;
			flex-wrap: wrap;
			gap: var(--sl-spacing-x-small, 0.5rem) var(--sl-spacing-large, 1.25rem);
			justify-content: center;

			label {
				display: inline-flex;
				align-items: center;
				gap: 0.25rem;
			}

			.field {
				inline-size: 4rem;
				min-block-size: 2rem;
				padding-inline: 0.4rem;
			}
		}

		.coordinates {
			margin: 0;
			color: var(--quiz-muted);
			font-size: var(--sl-font-size-small, 0.875rem);
			text-align: center;
			font-variant-numeric: tabular-nums;
		}

		.features {
			margin: 0;
			padding-inline-start: 1.25rem;
			font-size: var(--sl-font-size-small, 0.875rem);
		}
	`];

	static options = {
		...MathTask.options,
		mode: {
			type: "select" as const,
			label: (widget: Msg) => widget.msg("Activity"),
			options: [
				{ value: "plot", label: (widget: Msg) => widget.msg("Plot points") },
				{ value: "read", label: (widget: Msg) => widget.msg("Read coordinates") },
				{ value: "line", label: (widget: Msg) => widget.msg("Place a line") },
				{ value: "parabola", label: (widget: Msg) => widget.msg("Place a parabola") },
				{ value: "sliders", label: (widget: Msg) => widget.msg("Fit with sliders") },
				{ value: "sketch", label: (widget: Msg) => widget.msg("Sketch a graph") },
				{ value: "display", label: (widget: Msg) => widget.msg("Figure (no task)") },
			],
		},
		gradingMethod: {
			type: "select" as const,
			label: (widget: Msg) => widget.msg("Grading Method"),
			options: [partialOption, passFailOption, selfAssessmentOption, ungradedOption],
		},
		xMin: { type: Number, label: (widget: Msg) => widget.msg("x from") },
		xMax: { type: Number, label: (widget: Msg) => widget.msg("x to") },
		yMin: { type: Number, label: (widget: Msg) => widget.msg("y from") },
		yMax: { type: Number, label: (widget: Msg) => widget.msg("y to") },
		xStep: { type: Number, min: 0, label: (widget: Msg) => widget.msg("x grid step") },
		yStep: { type: Number, min: 0, label: (widget: Msg) => widget.msg("y grid step") },
		xLabel: { type: "string" as const, label: (widget: Msg) => widget.msg("x-axis label") },
		yLabel: { type: "string" as const, label: (widget: Msg) => widget.msg("y-axis label") },
		snap: { type: Number, min: 0, label: (widget: Msg) => widget.msg("Snap to"), description: (widget: Msg) => widget.msg("Points move in steps of this size; 0 moves freely.") },
		tolerance: { type: Number, min: 0, label: (widget: Msg) => widget.msg("Tolerance (±)") },
		features: {
			type: "string" as const,
			label: (widget: Msg) => widget.msg("Features to check"),
			description: (widget: Msg) => widget.msg("Any of: zeros y-intercept extrema monotonicity"),
		},
	};

	override get options() {
		const hidden: string[] = [];
		if (this.mode === "display") hidden.push("gradingMethod", "points", "hideScoring", "rubric", "label", "tolerance", "snap", "features");
		if (this.mode !== "sketch") hidden.push("features");
		if (this.mode === "read" || this.mode === "sliders" || this.mode === "sketch") hidden.push("snap");
		return this.declarationsWithout("options", hidden);
	}

	/** The activity: `plot` (default), `read`, `line`, `parabola`, `sliders`, `sketch`, or `display` for a figure. */
	@property({ type: String, reflect: true, useDefault: true })
	accessor mode: "display" | "plot" | "read" | "line" | "parabola" | "sliders" | "sketch" = "plot";

	/** `partial` (default; credit per point, coordinate, slider or feature), `pass-fail`, `self-assess` or `ungraded`. */
	@property({ type: String, attribute: "grading-method", reflect: true, useDefault: true })
	accessor gradingMethod: "partial" | "pass-fail" | "self-assess" | "ungraded" = "partial";

	/** The smallest x value shown. */
	@property({ type: Number, attribute: "x-min", reflect: true, useDefault: true })
	accessor xMin = -5;

	/** The largest x value shown. */
	@property({ type: Number, attribute: "x-max", reflect: true, useDefault: true })
	accessor xMax = 5;

	/** The smallest y value shown. */
	@property({ type: Number, attribute: "y-min", reflect: true, useDefault: true })
	accessor yMin = -5;

	/** The largest y value shown. */
	@property({ type: Number, attribute: "y-max", reflect: true, useDefault: true })
	accessor yMax = 5;

	/** The distance of grid lines and ticks on the x-axis. */
	@property({ type: Number, attribute: "x-step", reflect: true, useDefault: true })
	accessor xStep = 1;

	/** The distance of the grid lines and labels on the y-axis. */
	@property({ type: Number, attribute: "y-step", reflect: true, useDefault: true })
	accessor yStep = 1;

	/** The label of the x-axis. */
	@property({ type: String, attribute: "x-label", reflect: true, useDefault: true })
	accessor xLabel = "x";

	/** The label of the y-axis. */
	@property({ type: String, attribute: "y-label", reflect: true, useDefault: true })
	accessor yLabel = "y";

	/** Points that learners drag move in steps of this size; 0 moves freely. */
	@property({ type: Number, reflect: true, useDefault: true })
	accessor snap = 1;

	/**
	 * Graphs shown in every mode, as a JSON array of expressions in x (`["x^2", "f(x) = 2x+1"]`) or of
	 * `{"expression", "label"}`. In `sliders` mode, the first graph uses the sliders' parameters.
	 */
	@property({ type: Array, reflect: true, converter: jsonConverter })
	accessor functions: unknown;

	/** Points shown, as JSON `[{"x": 1, "y": 2, "label": "A"}]`. In `read` mode, learners type the coordinates of the labelled ones. */
	@property({ type: Array, reflect: true, converter: jsonConverter })
	accessor marks: unknown;

	/** The sliders of `sliders` mode, as JSON `{"a": {"min": -5, "max": 5, "step": 0.5, "value": 1}}`. */
	@property({ type: Object, reflect: true, converter: jsonConverter })
	accessor parameters: unknown;

	/**
	 * The correct answer, obfuscated: in `plot` mode the points as JSON (`[{"x": 1, "y": 2}]`); in `line`,
	 * `parabola` and `sketch` the graph as an expression in x (`2x-1`, `y = (x-1)^2 - 4`, `x = 3` for a vertical
	 * line); in `sliders` the parameter values as JSON (`{"a": 2, "b": -1}`). `read` mode needs none.
	 */
	@property({ type: String, reflect: true, useDefault: true, converter: encryptedProperty })
	accessor solution: unknown = "";

	/** Features that a sketch has to show, space-separated: `zeros`, `y-intercept`, `extrema`, `monotonicity`. */
	@property({ type: String, reflect: true, useDefault: true })
	accessor features = "zeros y-intercept extrema";

	/** How far a point, coordinate, slider or feature may be off. Without it: half the snap or slider step, 0.5 for sketches. */
	@property({ type: Number, reflect: true })
	accessor tolerance: number | undefined;

	@state() private accessor placed: Point[] = [];
	@state() private accessor selected = -1;
	@state() private accessor strokes: Point[][] = [];
	@state() private accessor values: Record<string, number> = {};
	@state() private accessor readAnswers: Record<string, { x: string; y: string }> = {};
	@state() private accessor touched = false;
	@state() private accessor parts: boolean[] | undefined;
	@state() private accessor featureResults: { feature: Feature; correct: boolean }[] | undefined;
	@state() private accessor mathLoaded = mathReady();

	private svgRef = createRef<SVGSVGElement>();
	@state() private accessor drawnWidth = 480;
	#drawn = new DrawnWidth(width => {
		const next = Math.round(Math.min(480, width));
		if (Math.abs(next - this.drawnWidth) >= 4) this.drawnWidth = next;
	});
	private dragging: { index: number; target: "answer" | "solution"; pointer: number } | undefined;
	private drawing: number | undefined;
	private compiled = new Map<string, ReturnType<typeof functionOf>>();

	protected get isTask() {
		return this.mode !== "display";
	}

	connectedCallback() {
		super.connectedCallback();
		if (!this.mathLoaded) loadMath().then(() => (this.mathLoaded = true), () => {});
	}

	private get view() {
		return new PlaneView({ xMin: this.xMin, xMax: this.xMax, yMin: this.yMin, yMax: this.yMax, xStep: this.xStep, yStep: this.yStep }, this.drawnWidth);
	}

	private get graphs() {
		return graphsOf(this.functions).map(splitLabel);
	}

	private get shownPoints() {
		return pointsOf(this.marks);
	}

	private get sliderSpecs() {
		return parametersOf(this.parameters);
	}

	private get featureList(): Feature[] {
		const list = this.features.split(/[\s,]+/).filter((name): name is Feature => (FEATURES as string[]).includes(name));
		return list.length ? list : ["zeros", "y-intercept", "extrema"];
	}

	private get effectiveTolerance() {
		if (this.tolerance !== undefined && Number.isFinite(this.tolerance) && this.tolerance >= 0) return this.tolerance;
		if (this.mode === "sketch") return 0.5;
		if (this.mode === "read") return 0;
		return this.snap > 0 ? this.snap / 2 : 0.25;
	}

	private compile(expression: string) {
		if (!this.mathLoaded) return undefined;
		if (!this.compiled.has(expression)) {
			if (this.compiled.size > 50) this.compiled.clear();
			this.compiled.set(expression, functionOf(expression));
		}
		return this.compiled.get(expression);
	}

	private get solutionPoints(): LabelledPoint[] {
		return pointsOf(solutionJson(this.solution));
	}

	private get solutionValues(): Record<string, number> {
		const value = solutionJson(this.solution);
		if (!isRecord(value)) return {};
		return Object.fromEntries(Object.entries(value).filter(([, v]) => Number.isFinite(Number(v))).map(([k, v]) => [k, Number(v)]));
	}

	/** A vertical line `x = c`, or undefined. */
	private verticalLine(expression: string): number | undefined {
		const expr = tryParseMath(expression);
		if (expr?.type === "relation" && expr.op === "Equal" && expr.left.type === "symbol" && expr.left.name === "x") {
			const value = evaluate(expr.right);
			return Number.isFinite(value) ? value : undefined;
		}
		return undefined;
	}

	private snapPoint(point: Point): Point {
		const clamped = this.view.clamp(point.x, point.y);
		return { x: snap(clamped.x, this.snap), y: snap(clamped.y, this.snap) };
	}

	/** The starting handles of a line or parabola: not the solution, so that learners have to move them. */
	private initialHandles(): Point[] {
		const { xMin, xMax, yMin, yMax } = this.view.bounds;
		const cx = snap(xMin + (xMax - xMin) * 0.5, this.snap || 0.5);
		const cy = snap(yMin + (yMax - yMin) * 0.5, this.snap || 0.5);
		const dx = Math.max(this.snap || 1, snap((xMax - xMin) * 0.2, this.snap || 0.5));
		if (this.mode === "line") return [{ x: cx - dx, y: cy }, { x: cx + dx, y: cy }];
		if (this.mode === "parabola") return [{ x: cx, y: cy }, { x: cx + dx, y: Math.min(yMax, cy + dx) }];
		return [];
	}

	protected willUpdate(changed: PropertyValues) {
		super.willUpdate(changed);
		if (changed.has("mode") || ((this.mode === "line" || this.mode === "parabola") && this.placed.length !== 2)) {
			if (changed.has("mode")) this.reset();
			else this.placed = this.initialHandles();
		}
		if (!this.hasUpdated || changed.has("parameters") || changed.has("mode")) {
			const specs = this.sliderSpecs;
			const values: Record<string, number> = {};
			for (const [name, spec] of Object.entries(specs)) values[name] = this.values[name] ?? spec.value;
			this.values = values;
		}
	}

	protected updated(changed: PropertyValues) {
		super.updated(changed);
		this.#drawn.observe(this.svgRef.value);
	}

	disconnectedCallback() {
		super.disconnectedCallback();
		this.#drawn.disconnect();
	}

	checkValidity() {
		switch (this.mode) {
			case "plot":
				return this.placed.length > 0;
			case "read":
				return this.shownPoints.filter(point => point.label).every(point => {
					const answer = this.readAnswers[point.label!];
					return answer && answer.x.trim() && answer.y.trim();
				});
			case "line":
			case "parabola":
			case "sliders":
				return this.touched;
			case "sketch":
				return this.sketchGraph.length > 1 && coverage(this.sketchGraph, this.view.bounds.xMin, this.view.bounds.xMax) >= 0.5;
			default:
				return true;
		}
	}

	protected get requiredWarningMessage() {
		switch (this.mode) {
			case "plot":
				return this.msg("Place at least one point.");
			case "line":
			case "parabola":
				return this.msg("Move the points of the graph first.");
			case "sliders":
				return this.msg("Move the sliders first.");
			case "sketch":
				return this.msg("Draw the graph across at least half of the plane.");
			default:
				return this.msg("Answer the task first.");
		}
	}

	private get sketchGraph(): Point[] {
		const { xMin, xMax } = this.view.bounds;
		return strokeToGraph(this.strokes.flat(), (xMax - xMin) / 120);
	}

	private share(parts: boolean[]) {
		this.parts = parts;
		if (!parts.length) return 0;
		const correct = parts.filter(Boolean).length;
		if (this.gradingMethod === "pass-fail") return correct === parts.length ? 1 : 0;
		return correct / parts.length;
	}

	checkAnswer(detailedFeedback: boolean) {
		this.featureResults = undefined;
		const tolerance = this.effectiveTolerance;
		const { xMin, xMax, yMin, yMax } = this.view.bounds;
		let result = 0;
		switch (this.mode) {
			case "plot": {
				const solution = this.solutionPoints;
				const used = new Set<number>();
				const parts = solution.map(target => {
					const index = this.placed.findIndex((point, i) => !used.has(i) && withinTolerance(point.x, target.x, tolerance) && withinTolerance(point.y, target.y, tolerance));
					if (index < 0) return false;
					used.add(index);
					return true;
				});
				// Extra points count as wrong parts.
				for (let i = parts.length; i < this.placed.length; i++) parts.push(false);
				result = this.share(parts);
				break;
			}
			case "read": {
				const parts = this.shownPoints.filter(point => point.label).flatMap(point => {
					const answer = this.readAnswers[point.label!] ?? { x: "", y: "" };
					const x = parseNumber(answer.x);
					const y = parseNumber(answer.y);
					return [x !== undefined && withinTolerance(x, point.x, tolerance), y !== undefined && withinTolerance(y, point.y, tolerance)];
				});
				result = this.share(parts);
				break;
			}
			case "line":
			case "parabola": {
				const expression = solutionText(this.solution);
				const [a, b] = this.placed;
				let correct = false;
				const vertical = this.mode === "line" ? this.verticalLine(expression) : undefined;
				if (vertical !== undefined) correct = Math.abs(a.x - b.x) < 1e-9 && withinTolerance(a.x, vertical, tolerance);
				else {
					const target = this.compile(expression);
					const answer = this.mode === "line" ? lineThrough(a, b) : parabolaThrough(a, b);
					correct = Boolean(target && answer && sameGraph(answer, x => target(x), xMin, xMax, Math.max(tolerance, 1e-6) * 2));
					// A parabola is fixed by its vertex and one point: compare them directly as well.
					if (correct && this.mode === "parabola" && target) {
						const samples = sample(x => target(x), xMin, xMax, 400);
						const extremum = featuresOf(samples).extrema[0];
						correct = !extremum || (withinTolerance(a.x, extremum.x, tolerance + (xMax - xMin) / 400) && withinTolerance(a.y, extremum.y, tolerance + 1e-6));
					}
				}
				result = this.share([correct]);
				break;
			}
			case "sliders": {
				const solution = this.solutionValues;
				const specs = this.sliderSpecs;
				const parts = Object.keys(solution).filter(name => name in specs).map(name => {
					const allowed = this.tolerance !== undefined && Number.isFinite(this.tolerance) ? this.tolerance : specs[name].step / 2;
					return withinTolerance(this.values[name] ?? NaN, solution[name], allowed);
				});
				result = this.share(parts);
				break;
			}
			case "sketch": {
				const target = this.compile(solutionText(this.solution));
				if (!target) {
					result = this.share([false]);
					break;
				}
				const prominence = (yMax - yMin) * 0.04;
				const solutionFeatures = featuresOf(sample(x => target(x), xMin, xMax, 240).map(p => ({ x: p.x, y: Math.max(yMin - (yMax - yMin), Math.min(yMax + (yMax - yMin), p.y)) })), prominence);
				const sketchFeatures = featuresOf(this.sketchGraph, Math.max(prominence, tolerance / 2));
				const results = compareFeatures(sketchFeatures, solutionFeatures, this.featureList, tolerance);
				this.featureResults = results;
				result = this.share(results.map(entry => entry.correct));
				break;
			}
		}
		if (!detailedFeedback) {
			this.parts = undefined;
			this.featureResults = undefined;
		}
		return result;
	}

	reset() {
		this.placed = this.initialHandles();
		this.selected = -1;
		this.strokes = [];
		this.readAnswers = {};
		this.touched = false;
		this.parts = undefined;
		this.featureResults = undefined;
		const values: Record<string, number> = {};
		for (const [name, spec] of Object.entries(this.sliderSpecs)) values[name] = spec.value;
		this.values = values;
	}

	// Interaction: learners move their points; authors place the solution points of plot mode.

	private get editsSolutionPoints() {
		return this.editing && this.mode === "plot";
	}

	private get interactive() {
		return this.editsSolutionPoints || (!this.locked && (this.mode === "plot" || this.mode === "line" || this.mode === "parabola" || this.mode === "sketch"));
	}

	private pointList(target: "answer" | "solution") {
		return target === "solution" ? this.solutionPoints.map(({ x, y }) => ({ x, y })) : this.placed;
	}

	private setPointList(target: "answer" | "solution", points: Point[]) {
		if (target === "solution") {
			if (this.editing) this.solution = JSON.stringify(points.map(({ x, y }) => ({ x, y })));
		} else {
			this.placed = points;
			this.touched = true;
			this.showRequiredWarning(false);
		}
	}

	private onPointerDown(event: PointerEvent) {
		const element = this.svgRef.value;
		if (!element || !this.interactive || event.button > 0) return;
		const target = this.editsSolutionPoints ? "solution" : "answer";
		const position = this.view.fromEvent(event, element);
		if (!this.view.contains(position.x, position.y)) return;
		event.preventDefault();
		if (this.mode === "sketch" && !this.editing) {
			this.drawing = event.pointerId;
			element.setPointerCapture(event.pointerId);
			this.strokes = [...this.strokes, [position]];
			this.touched = true;
			return;
		}
		const handle = (event.target as Element).closest<SVGGElement>("[data-index]");
		const list = this.pointList(target);
		let index = handle ? Number(handle.dataset.index) : -1;
		if (index < 0) {
			if (this.mode !== "plot" || list.length >= MAX_POINTS) return;
			const point = this.snapPoint(position);
			this.setPointList(target, [...list, point]);
			index = list.length;
		}
		this.selected = index;
		this.dragging = { index, target, pointer: event.pointerId };
		element.setPointerCapture(event.pointerId);
		handle?.focus({ preventScroll: true });
	}

	private onPointerMove(event: PointerEvent) {
		const element = this.svgRef.value;
		if (!element) return;
		if (this.drawing === event.pointerId) {
			const position = this.view.fromEvent(event, element);
			const strokes = this.strokes.slice();
			strokes[strokes.length - 1] = [...strokes[strokes.length - 1], this.view.clamp(position.x, position.y)];
			this.strokes = strokes;
			return;
		}
		if (!this.dragging || this.dragging.pointer !== event.pointerId) return;
		const point = this.snapPoint(this.view.fromEvent(event, element));
		const list = this.pointList(this.dragging.target).slice();
		const current = list[this.dragging.index];
		if (!current || (current.x === point.x && current.y === point.y)) return;
		list[this.dragging.index] = point;
		this.setPointList(this.dragging.target, list);
	}

	private onPointerUp(event: PointerEvent) {
		if (this.drawing === event.pointerId) this.drawing = undefined;
		if (this.dragging?.pointer === event.pointerId) this.dragging = undefined;
	}

	private onHandleKey(event: KeyboardEvent, index: number, target: "answer" | "solution") {
		const step = this.snap > 0 ? this.snap : Math.min(this.view.bounds.xStep, this.view.bounds.yStep) / 10;
		const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
		const list = this.pointList(target).slice();
		if (event.key in moves) {
			event.preventDefault();
			const [dx, dy] = moves[event.key];
			const point = list[index];
			const next = this.view.clamp(point.x + dx, point.y + dy);
			list[index] = { x: snap(next.x, this.snap), y: snap(next.y, this.snap) };
			this.setPointList(target, list);
		} else if ((event.key === "Delete" || event.key === "Backspace") && this.mode === "plot") {
			event.preventDefault();
			list.splice(index, 1);
			this.setPointList(target, list);
			this.selected = -1;
		}
	}

	/** Adds a point at the first free grid point near the origin, for keyboard users. */
	private addPoint(target: "answer" | "solution") {
		const list = this.pointList(target);
		if (list.length >= MAX_POINTS) return;
		const origin = this.snapPoint({ x: 0, y: 0 });
		const step = this.snap > 0 ? this.snap : 1;
		let point = origin;
		for (let ring = 0; ring < 20 && list.some(p => p.x === point.x && p.y === point.y); ring++) point = this.snapPoint({ x: origin.x + step * (ring + 1), y: origin.y });
		this.setPointList(target, [...list, point]);
		this.selected = list.length;
		void this.updateComplete.then(() => this.renderRoot.querySelector<SVGGElement>(`[data-index="${list.length}"]`)?.focus());
	}

	private removeSelected(target: "answer" | "solution") {
		const list = this.pointList(target).slice();
		if (this.selected < 0 || this.selected >= list.length) return;
		list.splice(this.selected, 1);
		this.setPointList(target, list);
		this.selected = -1;
	}

	// Rendering

	private coordinateText(point: Point) {
		return `(${formatNumber(point.x, this.locale, 3)} | ${formatNumber(point.y, this.locale, 3)})`;
	}

	private Handle(point: Point, index: number, target: "answer" | "solution", label: string): SVGTemplateResult {
		const view = this.view;
		const active = this.interactive;
		return svg`<g class=${classMap({ handle: true, selected: this.selected === index })} data-index=${index}
			tabindex=${active ? 0 : -1} role=${active ? "button" : "img"}
			aria-label=${`${label} ${this.coordinateText(point)}`}
			@keydown=${(event: KeyboardEvent) => active && this.onHandleKey(event, index, target)}
			@focus=${() => (this.selected = index)}>
			<circle class="hit" cx=${view.px(point.x)} cy=${view.py(point.y)} r="14"></circle>
			<circle class="dot" cx=${view.px(point.x)} cy=${view.py(point.y)} r="6"></circle>
		</g>`;
	}

	private Graph(fn: (x: number) => number, className: string, color: string) {
		return svg`<path class=${`graph ${className}`} style=${`--graph-color: ${color}`} d=${this.view.graphPath(fn)}></path>`;
	}

	/** The labels of the graphs, placed clear of each other and of the labelled points. */
	private GraphLabels(graphs: GraphItem[]) {
		const view = this.view;
		const labelled = graphs.flatMap((graph, index) => {
			const fn = graph.label ? this.compile(graph.expression) : undefined;
			const values = this.mode === "sliders" && index === 0 ? this.values : {};
			return fn ? [{ fn: (x: number) => fn(x, values), label: graph.label!, color: GRAPH_COLORS[(index + 1) % GRAPH_COLORS.length] }] : [];
		});
		if (!labelled.length) return nothing;
		const occupied: Box[] = this.shownPoints.flatMap(point => {
			const x = view.px(point.x);
			const y = view.py(point.y);
			const dot = { x: x - 6, y: y - 6, width: 12, height: 12 };
			return point.label ? [dot, labelBox(point.label, x + 7, y - 7)] : [dot];
		});
		const places = placeGraphLabels(view, labelled, occupied);
		return labelled.map((graph, index) => {
			const place = places[index];
			return place ? svg`<text class="point-label" x=${place.x} y=${place.y} style=${`fill: ${graph.color}`}>${graph.label}</text>` : null;
		});
	}

	private Plane() {
		const view = this.view;
		const clip = view.clip;
		const clipId = "plane-clip";
		const graphs = this.graphs;
		const checked = this.parts !== undefined && !this.isSelfAssessment;
		const allCorrect = checked && this.parts!.every(Boolean);
		const answerTarget = this.editsSolutionPoints ? "solution" : "answer";
		const learnerPoints = this.editsSolutionPoints ? this.solutionPoints : this.placed;
		const solutionExpression = solutionText(this.solution);
		const showSolutionGraph = this.editing && ["line", "parabola", "sketch"].includes(this.mode);
		const solutionFn = showSolutionGraph ? this.compile(solutionExpression) : undefined;
		const vertical = showSolutionGraph && this.mode === "line" ? this.verticalLine(solutionExpression) : undefined;
		const label = this.msg("Coordinate plane");

		let learnerGraph: SVGTemplateResult | typeof nothing = nothing;
		if (!this.editing && (this.mode === "line" || this.mode === "parabola") && this.placed.length === 2) {
			const [a, b] = this.placed;
			const fn = this.mode === "line" ? lineThrough(a, b) : parabolaThrough(a, b);
			learnerGraph = fn
				? this.Graph(fn, "learner-graph", "var(--graph-color)")
				: svg`<line class="graph" x1=${view.px(a.x)} x2=${view.px(a.x)} y1=${clip.y} y2=${clip.y + clip.height}></line>`;
		}

		return svg`<svg class=${classMap({ plane: true, correct: checked && allCorrect, wrong: checked && !allCorrect })}
			viewBox="0 0 ${view.width} ${view.height}" role="group" aria-label=${label}
			${ref(this.svgRef)}
			@pointerdown=${this.onPointerDown} @pointermove=${this.onPointerMove} @pointerup=${this.onPointerUp} @pointercancel=${this.onPointerUp}>
			<defs><clipPath id=${clipId}><rect x=${clip.x} y=${clip.y} width=${clip.width} height=${clip.height}></rect></clipPath></defs>
			<rect x=${clip.x} y=${clip.y} width=${clip.width} height=${clip.height} fill="transparent"></rect>
			${view.grid(this.xLabel, this.yLabel, this.locale)}
			<g clip-path=${`url(#${clipId})`}>
				${graphs.map((graph, index) => {
					const fn = this.compile(graph.expression);
					if (!fn) return null;
					const values = this.mode === "sliders" && index === 0 ? this.values : {};
					const color = this.mode === "sliders" && index === 0 ? "var(--answer-color, var(--sl-color-primary-600, #0284c7))" : GRAPH_COLORS[(index + 1) % GRAPH_COLORS.length];
					return this.Graph(x => fn(x, values), index === 0 && this.mode === "sliders" ? "learner" : "given", color);
				})}
				${solutionFn ? this.Graph(x => solutionFn(x), "solution", "") : nothing}
				${vertical !== undefined ? svg`<line class="graph solution" x1=${view.px(vertical)} x2=${view.px(vertical)} y1=${clip.y} y2=${clip.y + clip.height}></line>` : nothing}
				<g class="learner">${learnerGraph}</g>
				${this.mode === "sketch" ? svg`<g class="learner">${this.strokes.map(stroke => svg`<path class="stroke" d=${view.polyline(stroke)}></path>`)}</g>` : nothing}
			</g>
			${this.GraphLabels(graphs)}
			${this.shownPoints.map(point => svg`<g class="point" role="img" aria-label=${`${point.label ?? this.msg("Point")} ${this.coordinateText(point)}`}>
				<circle cx=${view.px(point.x)} cy=${view.py(point.y)} r="5" fill="var(--sl-color-neutral-800, #27272a)"></circle>
				${point.label ? svg`<text class="point-label" x=${view.px(point.x) + 7} y=${view.py(point.y) - 7}>${point.label}</text>` : null}
			</g>`)}
			${this.mode === "plot" || this.mode === "line" || this.mode === "parabola"
				? svg`<g class=${this.editsSolutionPoints ? "solution-point" : "learner"}>
					${(this.editing && this.mode !== "plot" ? [] : learnerPoints).map((point, index) => this.Handle(point, index, answerTarget,
						this.mode === "parabola" ? (index === 0 ? this.msg("Vertex") : this.msg("Point on the parabola")) : this.msg(str`Point ${index + 1}`)))}
				</g>`
				: nothing}
		</svg>`;
	}

	private Sliders() {
		const specs = this.sliderSpecs;
		const names = Object.keys(specs);
		if (!names.length) return this.editing ? html`<p class="helper">${this.msg("Add sliders below.")}</p>` : nothing;
		const solution = this.editing ? this.solutionValues : {};
		return html`<div class="sliders">
			${names.map(name => {
				const spec = specs[name];
				const value = this.editing ? (solution[name] ?? spec.value) : (this.values[name] ?? spec.value);
				return html`<label for=${`slider-${name}`}><i>${name}</i></label>
					<input id=${`slider-${name}`} type="range" min=${spec.min} max=${spec.max} step=${spec.step} .value=${String(value)}
						?disabled=${!this.editing && this.locked}
						aria-valuetext=${formatNumber(value, this.locale, 4)}
						@input=${(event: Event) => {
							const next = Number((event.currentTarget as HTMLInputElement).value);
							if (this.editing) this.solution = JSON.stringify({ ...this.solutionValues, [name]: next });
							else {
								this.values = { ...this.values, [name]: next };
								this.touched = true;
								this.showRequiredWarning(false);
							}
						}} />
					<output>${formatNumber(value, this.locale, 4)}</output>`;
			})}
		</div>`;
	}

	private ReadFields() {
		const labelled = this.shownPoints.filter(point => point.label);
		if (!labelled.length) return this.editing ? html`<p class="helper">${this.msg("Add labelled points, such as A(1|2), below.")}</p>` : nothing;
		let part = 0;
		return html`<div class="read-fields">
			${labelled.map(point => {
				const answer = this.readAnswers[point.label!] ?? { x: "", y: "" };
				const field = (axis: "x" | "y") => {
					const correct = this.parts?.[part++];
					return html`<input class=${classMap({ field: true, correct: correct === true && !this.isSelfAssessment, wrong: correct === false && !this.isSelfAssessment })}
						type="text" inputmode="decimal" autocomplete="off" aria-label=${`${point.label}: ${axis}`}
						?disabled=${this.locked} .value=${answer[axis]}
						@input=${(event: Event) => {
							const current = this.readAnswers[point.label!] ?? { x: "", y: "" };
							this.readAnswers = { ...this.readAnswers, [point.label!]: { ...current, [axis]: (event.currentTarget as HTMLInputElement).value } };
							this.showRequiredWarning(false);
						}} />`;
				};
				return html`<label><b>${point.label}</b> = (${field("x")} | ${field("y")})</label>`;
			})}
		</div>`;
	}

	private PointControls() {
		if (this.mode !== "plot" || (!this.editing && this.locked)) return nothing;
		const target = this.editsSolutionPoints ? "solution" : "answer";
		const list = this.pointList(target);
		return html`<div class="controls">
			<button type="button" class="button small" ?disabled=${list.length >= MAX_POINTS} @click=${() => this.addPoint(target)}>${this.msg("Add point")}</button>
			<button type="button" class="button small" ?disabled=${this.selected < 0 || this.selected >= list.length} @click=${() => this.removeSelected(target)}>${this.msg("Remove point")}</button>
		</div>`;
	}

	private AuthorPanel() {
		const graphs = graphsOf(this.functions).map(item => (item.label ? `${item.label}(x) = ${item.expression}` : item.expression)).join("\n");
		const points = this.shownPoints.map(pointLine).join("\n");
		const sliders = Object.entries(this.sliderSpecs).map(([name, spec]) => `${name} ${spec.min} ${spec.max} ${spec.step} ${spec.value}`).join("\n");
		const expression = solutionText(this.solution);
		const needsExpression = ["line", "parabola", "sketch"].includes(this.mode);
		const invalid = needsExpression && this.mathLoaded && expression.trim() !== "" && this.verticalLine(expression) === undefined && !this.compile(expression);
		return html`<div class="author" part="solution-editor">
			<span class="author-title">${this.mode === "display" ? this.msg("Figure") : this.msg("Plane and solution")}</span>
			${this.mode === "plot" ? html`<span class="helper">${this.msg("Click the plane to place the solution points; drag to move them.")}</span>` : nothing}
			${needsExpression ? html`<label>${this.msg("Solution graph (expression in x)")}
				<input class="field" type="text" autocomplete="off" spellcheck="false" .value=${expression}
					@change=${(event: Event) => (this.solution = (event.currentTarget as HTMLInputElement).value.trim())} />
			</label>` : nothing}
			${invalid ? html`<span class="error" role="alert">${this.msg("The solution is not a valid formula.")}</span>` : nothing}
			${this.mode === "sliders" ? html`<span class="helper">${this.msg("Set the sliders to the solution.")}</span>` : nothing}
			<label>${this.msg("Graphs shown (one expression in x per line)")}
				<textarea class="field" rows="2" spellcheck="false" .value=${graphs}
					@change=${(event: Event) => {
						const lines = (event.currentTarget as HTMLTextAreaElement).value.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
						if (lines.length) this.functions = lines;
						else this.removeAttribute("functions");
					}}></textarea>
			</label>
			<label>${this.msg("Points shown (one per line, such as A(1|2))")}
				<textarea class="field" rows="2" spellcheck="false" .value=${points}
					@change=${(event: Event) => {
						const parsed = parsePointLines((event.currentTarget as HTMLTextAreaElement).value);
						if (parsed.length) this.marks = parsed;
						else this.removeAttribute("marks");
					}}></textarea>
			</label>
			${this.mode === "sliders" ? html`<label>${this.msg("Sliders (one per line: name, minimum, maximum, step, start)")}
				<textarea class="field" rows="2" spellcheck="false" .value=${sliders}
					@change=${(event: Event) => {
						const parameters: Record<string, Parameter> = {};
						for (const line of (event.currentTarget as HTMLTextAreaElement).value.split(/\r?\n/)) {
							const [name, ...numbers] = line.trim().split(/\s+/);
							if (!name || !/^[A-Za-z]\w*$/.test(name) || name === "x") continue;
							const [min = -5, max = 5, step = 0.1, value = min] = numbers.map(Number).filter(Number.isFinite);
							parameters[name] = { min, max, step, value };
						}
						if (Object.keys(parameters).length) this.parameters = parameters;
						else this.removeAttribute("parameters");
					}}></textarea>
			</label>` : nothing}
		</div>`;
	}

	protected renderAnswer() {
		const placedText = this.mode === "plot" && this.placed.length && !this.editing
			? html`<p class="coordinates" aria-live="polite">${this.msg("Your points:")} ${this.placed.map(point => this.coordinateText(point)).join(", ")}</p>`
			: nothing;
		return html`<div class="plane-wrap">
				${this.Plane()}
				${placedText}
				${this.PointControls()}
				${this.mode === "sliders" ? this.Sliders() : nothing}
				${this.mode === "read" ? this.ReadFields() : nothing}
				${this.mode === "sketch" && !this.locked && this.strokes.length ? html`<div class="controls">
					<button type="button" class="button small" @click=${() => (this.strokes = [])}>${this.msg("Clear drawing")}</button>
				</div>` : nothing}
			</div>
			${this.editing ? this.AuthorPanel() : nothing}`;
	}

	protected renderResultDetail() {
		if (this.isSelfAssessment) return nothing;
		if (this.featureResults?.length) {
			const names: Record<Feature, string> = {
				zeros: this.msg("Zeros"),
				"y-intercept": this.msg("y-intercept"),
				extrema: this.msg("Highest and lowest points"),
				monotonicity: this.msg("Rising and falling"),
			};
			return html`<ul class="features">
				${this.featureResults.map(result => html`<li>${names[result.feature]}: ${result.correct ? this.msg("right") : this.msg("not right")}</li>`)}
			</ul>`;
		}
		if (this.parts && this.parts.length > 1) {
			const correct = this.parts.filter(Boolean).length;
			return html`<p class="result-detail">${this.msg(str`${correct} of ${this.parts.length} parts are right.`)}</p>`;
		}
		return nothing;
	}
}

