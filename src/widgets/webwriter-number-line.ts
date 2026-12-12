import { str } from "@lit/localize";
import { registerQuizType } from "@webwriter/tasks/api";
import { css, html, nothing, svg, type PropertyValues } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { classMap } from "lit/directives/class-map.js";
import { createRef, ref } from "lit/directives/ref.js";
import { name as packageId } from "../../package.json";
import { encryptedProperty } from "../components/encrypted-property";
import { messageFor } from "../components/localization";
import { MathTask, partialOption, passFailOption, selfAssessmentOption, ungradedOption } from "../components/math-task";
import { DrawnWidth, ticks } from "../components/plane";
import NumberLineIcon from "../icons/number-line.svg";
import { formatFraction, formatNumber, parseNumber, snap, withinTolerance } from "../model/numbers";
import { isRecord, jsonConverter, solutionJson } from "../model/values";

declare global {
	interface HTMLElementTagNameMap {
		"webwriter-number-line": WebwriterNumberLine;
	}
}

type Msg = { msg: WebwriterNumberLine["msg"] };
type Mode = "place" | "read" | "jumps" | "display";
type Mark = { value: number; label?: string };
type Jump = { from: number; to: number; label?: string };

/** The widest drawing of the line; narrower containers lay it out at their own width. */
const WIDTH = 720;
const MIN_WIDTH = 280;
const PAD = 24;
const AXIS_Y = 74;

registerQuizType({
	packageId,
	widgetPosition: 30,
	section: "show",
	id: "webwriter-number-line",
	getName: (locale, translate = messageFor(locale)) => translate("Number line"),
	icon: NumberLineIcon,
	createInstance: () => document.createElement("webwriter-number-line"),
	matches: element => element.localName === "webwriter-number-line" && element.getAttribute("mode") !== "display",
});

/** Marks as authored: numbers, or `{"value", "label"}`. */
export function marksOf(value: unknown): Mark[] {
	if (!Array.isArray(value)) return [];
	return value.flatMap(item => {
		if (typeof item === "number" && Number.isFinite(item)) return [{ value: item }];
		if (typeof item === "string" && parseNumber(item) !== undefined) return [{ value: parseNumber(item)! }];
		if (isRecord(item) && Number.isFinite(Number(item.value))) {
			return [{ value: Number(item.value), ...(typeof item.label === "string" && item.label ? { label: item.label } : {}) }];
		}
		return [];
	});
}

export function jumpsOf(value: unknown): Jump[] {
	if (!Array.isArray(value)) return [];
	return value.flatMap(item => (isRecord(item) && Number.isFinite(Number(item.from)) && Number.isFinite(Number(item.to))
		? [{ from: Number(item.from), to: Number(item.to), ...(typeof item.label === "string" && item.label ? { label: item.label } : {}) }]
		: []));
}

/**
 * A number line with any range and ticks. Learners place numbers on it (`mode="place"`), read the values of
 * marked points (`read`), or draw jumps from number to number (`jumps`), such as 3 + 4 + 2 as jumps from 3 to 7
 * to 9. With `mode="display"` it is a figure, not a task.
 */
@customElement("webwriter-number-line")
export class WebwriterNumberLine extends MathTask {
	static styles = [MathTask.styles, css`
		.line-wrap {
			display: grid;
			justify-items: center;
			gap: var(--sl-spacing-x-small, 0.5rem);
		}

		svg {
			display: block;
			inline-size: 100%;
			max-inline-size: 720px;
			block-size: auto;
			touch-action: none;
			-webkit-user-select: none;
			user-select: none;
			overflow: visible;
			font-family: var(--ww-font-family, system-ui, sans-serif);

			&:focus-visible {
				outline: none;
			}

			&:focus-visible .cursor {
				visibility: visible;
			}
		}

		.axis line,
		.axis path {
			stroke: var(--sl-color-neutral-700, #3f3f46);
			fill: var(--sl-color-neutral-700, #3f3f46);
			stroke-width: 1.5;
		}

		.axis .minor {
			stroke-width: 1;
		}

		text {
			fill: var(--sl-color-neutral-700, #3f3f46);
			font-size: 13px;
		}

		.mark circle {
			fill: var(--sl-color-neutral-800, #27272a);
		}

		.mark-label {
			font-weight: 600;
		}

		.answer circle,
		.answer path.arc {
			fill: var(--answer-color, var(--sl-color-primary-600, #0284c7));
		}

		.arc {
			fill: none !important;
			stroke: var(--arc-color, var(--sl-color-primary-600, #0284c7));
			stroke-width: 2;
		}

		.answer .arc {
			--arc-color: var(--answer-color, var(--sl-color-primary-600, #0284c7));
		}

		.arrowhead {
			fill: var(--arc-color, var(--sl-color-primary-600, #0284c7));
		}

		.answer .arrowhead {
			fill: var(--answer-color, var(--sl-color-primary-600, #0284c7));
		}

		.solution circle {
			fill: var(--sl-color-success-600, #16a34a);
		}

		.handle {
			cursor: grab;
			outline: none;
		}

		.handle:focus-visible circle.dot,
		.handle.selected circle.dot {
			stroke: var(--sl-color-primary-300, #7dd3fc);
			stroke-width: 6;
			paint-order: stroke;
		}

		.hit {
			fill: transparent !important;
		}

		.cursor {
			visibility: hidden;
			fill: var(--sl-color-primary-600, #0284c7);
		}

		svg.correct {
			--answer-color: var(--sl-color-success-700, #15803d);
		}

		svg.wrong {
			--answer-color: var(--sl-color-danger-700, #b91c1c);
		}

		.read-fields {
			display: flex;
			flex-wrap: wrap;
			justify-content: center;
			gap: var(--sl-spacing-x-small, 0.5rem) var(--sl-spacing-large, 1.25rem);

			label {
				display: inline-flex;
				gap: 0.35rem;
				align-items: center;
			}

			.field {
				inline-size: 5rem;
				min-block-size: 2rem;
			}
		}

		.controls {
			display: flex;
			flex-wrap: wrap;
			gap: var(--sl-spacing-x-small, 0.5rem);
			justify-content: center;
		}

		.status {
			margin: 0;
			color: var(--quiz-muted);
			font-size: var(--sl-font-size-small, 0.875rem);
			font-variant-numeric: tabular-nums;
		}
	`];

	static options = {
		...MathTask.options,
		mode: {
			type: "select" as const,
			label: (widget: Msg) => widget.msg("Activity"),
			options: [
				{ value: "place", label: (widget: Msg) => widget.msg("Place numbers") },
				{ value: "read", label: (widget: Msg) => widget.msg("Read marked numbers") },
				{ value: "jumps", label: (widget: Msg) => widget.msg("Draw jumps") },
				{ value: "display", label: (widget: Msg) => widget.msg("Figure (no task)") },
			],
		},
		gradingMethod: {
			type: "select" as const,
			label: (widget: Msg) => widget.msg("Grading Method"),
			options: [partialOption, passFailOption, selfAssessmentOption, ungradedOption],
		},
		min: { type: Number, label: (widget: Msg) => widget.msg("From") },
		max: { type: Number, label: (widget: Msg) => widget.msg("To") },
		step: { type: Number, min: 0, label: (widget: Msg) => widget.msg("Tick step") },
		labelStep: { type: Number, min: 0, label: (widget: Msg) => widget.msg("Label step") },
		snap: { type: Number, min: 0, label: (widget: Msg) => widget.msg("Snap to"), description: (widget: Msg) => widget.msg("Points move in steps of this size; 0 moves freely.") },
		tolerance: { type: Number, min: 0, label: (widget: Msg) => widget.msg("Tolerance (±)") },
		labelFormat: {
			type: "select" as const,
			label: (widget: Msg) => widget.msg("Labels"),
			options: [
				{ value: "decimal", label: (widget: Msg) => widget.msg("Decimals") },
				{ value: "fraction", label: (widget: Msg) => widget.msg("Fractions") },
			],
		},
	};

	override get options() {
		return this.declarationsWithout("options", this.mode === "display" ? ["gradingMethod", "points", "hideScoring", "rubric", "label", "tolerance", "snap"] : []);
	}

	/** `place` (default), `read`, `jumps`, or `display` for a figure. */
	@property({ type: String, reflect: true, useDefault: true })
	accessor mode: "place" | "read" | "jumps" | "display" = "place";

	/** `partial` (default; credit per number or jump), `pass-fail`, `self-assess` or `ungraded`. */
	@property({ type: String, attribute: "grading-method", reflect: true, useDefault: true })
	accessor gradingMethod: "partial" | "pass-fail" | "self-assess" | "ungraded" = "partial";

	/** The number at the start of the line. */
	@property({ type: Number, reflect: true, useDefault: true })
	accessor min = 0;

	/** The number at the end of the line. */
	@property({ type: Number, reflect: true, useDefault: true })
	accessor max = 10;

	/** The distance of ticks. */
	@property({ type: Number, reflect: true, useDefault: true })
	accessor step = 1;

	/** The distance of labelled ticks; without it, as many as fit. */
	@property({ type: Number, attribute: "label-step", reflect: true })
	accessor labelStep: number | undefined;

	/** Learners' points move in steps of this size; without it, the tick step. 0 moves freely. */
	@property({ type: Number, reflect: true })
	accessor snap: number | undefined;

	/** How far a number may be off; without it, half the snap step (0 in `read` mode). */
	@property({ type: Number, reflect: true })
	accessor tolerance: number | undefined;

	/** `decimal` (default) or `fraction` labels, such as 1/4 instead of 0.25. */
	@property({ type: String, attribute: "label-format", reflect: true, useDefault: true })
	accessor labelFormat: "decimal" | "fraction" = "decimal";

	/** Marked numbers, as JSON: numbers or `{"value", "label"}`. In `read` mode, learners type the values of the labelled ones. */
	@property({ type: Array, reflect: true, converter: jsonConverter })
	accessor marks: unknown;

	/** Jumps shown, as JSON `[{"from": 3, "to": 7, "label": "+4"}]`. */
	@property({ type: Array, reflect: true, converter: jsonConverter })
	accessor jumps: unknown;

	/**
	 * The correct answer, obfuscated: in `place` mode the numbers to place, as JSON (`[0.75]`, or
	 * `[{"value": 0.75, "label": "3/4"}]` to show learners a labelled point for each); in `jumps` mode the
	 * numbers that the jumps go through, starting point first (`[3, 7, 9]`). `read` mode needs none.
	 */
	@property({ type: String, reflect: true, useDefault: true, converter: encryptedProperty })
	accessor solution: unknown = "";

	@state() private accessor lineWidth = 600;
	#drawn = new DrawnWidth(width => {
		const next = Math.round(Math.min(WIDTH, Math.max(MIN_WIDTH, width)));
		if (Math.abs(next - this.lineWidth) >= 4) this.lineWidth = next;
	});
	@state() private accessor placed: (number | undefined)[] = [];
	@state() private accessor path: number[] = [];
	@state() private accessor readAnswers: Record<string, string> = {};
	@state() private accessor selected = -1;
	@state() private accessor cursor = 0;
	@state() private accessor parts: boolean[] | undefined;

	private svgRef = createRef<SVGSVGElement>();
	private dragging: { index: number; pointer: number; solution: boolean } | undefined;

	protected get isTask() {
		return this.mode !== "display";
	}

	private get range() {
		const min = Number.isFinite(this.min) ? this.min : 0;
		const max = Number.isFinite(this.max) && this.max > min ? this.max : min + 10;
		const step = this.step > 0 && (max - min) / this.step <= 400 ? this.step : (max - min) / 10;
		return { min, max, step };
	}

	private get snapStep() {
		return this.snap !== undefined && Number.isFinite(this.snap) && this.snap >= 0 ? this.snap : this.range.step;
	}

	private get effectiveTolerance() {
		if (this.tolerance !== undefined && Number.isFinite(this.tolerance) && this.tolerance >= 0) return this.tolerance;
		return this.mode === "read" ? 0 : this.snapStep > 0 ? this.snapStep / 2 : this.range.step / 4;
	}

	private get solutionMarks(): Mark[] {
		return marksOf(solutionJson(this.solution));
	}

	private x(value: number) {
		const { min, max } = this.range;
		return PAD + ((value - min) / (max - min)) * (this.lineWidth - 2 * PAD);
	}

	private valueAt(px: number) {
		const { min, max } = this.range;
		const value = min + ((px - PAD) / (this.lineWidth - 2 * PAD)) * (max - min);
		return Math.min(max, Math.max(min, snap(value, this.snapStep)));
	}

	private format(value: number) {
		return this.labelFormat === "fraction" ? formatFraction(value, this.locale) : formatNumber(value, this.locale, 4);
	}

	protected updated(changed: PropertyValues) {
		super.updated(changed);
		this.#drawn.observe(this.svgRef.value);
	}

	disconnectedCallback() {
		super.disconnectedCallback();
		this.#drawn.disconnect();
	}

	protected willUpdate(changed: PropertyValues) {
		super.willUpdate(changed);
		if (changed.has("min") || changed.has("max")) this.cursor = Math.min(this.range.max, Math.max(this.range.min, this.cursor || this.range.min));
		if (!this.hasUpdated || changed.has("mode")) this.reset();
	}

	private get placeTargets(): Mark[] {
		const marks = this.solutionMarks;
		return marks.length ? marks : [{ value: NaN }];
	}

	checkValidity() {
		switch (this.mode) {
			case "place":
				return this.placed.some(value => value !== undefined);
			case "read":
				return marksOf(this.marks).filter(mark => mark.label).every(mark => (this.readAnswers[mark.label!] ?? "").trim() !== "");
			case "jumps":
				return this.path.length > 1;
			default:
				return true;
		}
	}

	protected get requiredWarningMessage() {
		return this.mode === "place" ? this.msg("Place the numbers first.") : this.mode === "jumps" ? this.msg("Draw at least one jump.") : this.msg("Answer the task first.");
	}

	private share(parts: boolean[]) {
		this.parts = parts;
		if (!parts.length) return 0;
		const correct = parts.filter(Boolean).length;
		return this.gradingMethod === "pass-fail" ? (correct === parts.length ? 1 : 0) : correct / parts.length;
	}

	checkAnswer(detailedFeedback: boolean) {
		const tolerance = this.effectiveTolerance;
		let result = 0;
		if (this.mode === "place") {
			const targets = this.solutionMarks;
			const labelled = targets.some(target => target.label);
			if (labelled) {
				result = this.share(targets.map((target, index) => this.placed[index] !== undefined && withinTolerance(this.placed[index]!, target.value, tolerance)));
			} else {
				const used = new Set<number>();
				const parts = targets.map(target => {
					const index = this.placed.findIndex((value, i) => value !== undefined && !used.has(i) && withinTolerance(value, target.value, tolerance));
					if (index >= 0) used.add(index);
					return index >= 0;
				});
				const extra = this.placed.filter(value => value !== undefined).length - used.size;
				for (let i = 0; i < extra; i++) parts.push(false);
				result = this.share(parts);
			}
		} else if (this.mode === "read") {
			result = this.share(marksOf(this.marks).filter(mark => mark.label).map(mark => {
				const value = parseNumber(this.readAnswers[mark.label!] ?? "");
				return value !== undefined && withinTolerance(value, mark.value, tolerance);
			}));
		} else if (this.mode === "jumps") {
			const target = this.solutionMarks.map(mark => mark.value);
			const parts = target.map((value, index) => this.path[index] !== undefined && withinTolerance(this.path[index], value, tolerance));
			for (let i = target.length; i < this.path.length; i++) parts.push(false);
			result = this.share(parts);
		}
		if (!detailedFeedback) this.parts = undefined;
		return result;
	}

	reset() {
		this.placed = [];
		this.path = [];
		this.readAnswers = {};
		this.selected = -1;
		this.parts = undefined;
	}

	private get editsSolution() {
		return this.editing && (this.mode === "place" || this.mode === "jumps");
	}

	private get interactive() {
		return this.editsSolution || (!this.locked && (this.mode === "place" || this.mode === "jumps"));
	}

	private writeSolution(values: number[]) {
		if (!this.editing) return;
		const labels = this.solutionMarks;
		this.solution = JSON.stringify(values.map((value, index) => (labels[index]?.label ? { value, label: labels[index].label } : value)));
	}

	/** Places a number at the cursor or pointer: a point in `place` mode, the next jump in `jumps` mode. */
	private act(value: number) {
		if (this.mode === "jumps") {
			if (this.editsSolution) this.writeSolution([...this.solutionMarks.map(mark => mark.value), value]);
			else {
				this.path = [...this.path, value];
				this.showRequiredWarning(false);
			}
			return;
		}
		if (this.editsSolution) {
			this.writeSolution([...this.solutionMarks.map(mark => mark.value), value]);
			return;
		}
		const targets = this.placeTargets;
		const labelled = targets.some(target => target.label);
		const placed = this.placed.slice();
		const free = labelled ? (this.selected >= 0 && placed[this.selected] === undefined ? this.selected : placed.findIndex((entry, i) => entry === undefined && i < targets.length)) : -1;
		if (labelled) {
			const index = free >= 0 ? free : placed.length < targets.length ? placed.length : -1;
			if (index < 0) return;
			placed[index] = value;
			this.selected = index;
		} else {
			if (placed.length >= Math.max(1, targets.length) && targets.length > 0 && !Number.isNaN(targets[0].value)) return;
			if (placed.length >= 12) return;
			placed.push(value);
			this.selected = placed.length - 1;
		}
		this.placed = placed;
		this.showRequiredWarning(false);
	}

	private undo() {
		if (this.mode === "jumps") {
			if (this.editsSolution) this.writeSolution(this.solutionMarks.slice(0, -1).map(mark => mark.value));
			else this.path = this.path.slice(0, -1);
		} else if (this.editsSolution) {
			const values = this.solutionMarks.map(mark => mark.value);
			values.splice(this.selected >= 0 ? this.selected : values.length - 1, 1);
			this.writeSolution(values);
			this.selected = -1;
		} else {
			const placed = this.placed.slice();
			const index = this.selected >= 0 ? this.selected : placed.length - 1;
			if (this.placeTargets.some(target => target.label)) placed[index] = undefined;
			else placed.splice(index, 1);
			this.placed = placed;
			this.selected = -1;
		}
	}

	private pointerValue(event: PointerEvent) {
		const element = this.svgRef.value!;
		const matrix = element.getScreenCTM();
		const point = matrix ? new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse()) : { x: 0 };
		return this.valueAt(point.x);
	}

	private onPointerDown(event: PointerEvent) {
		if (!this.interactive || !this.svgRef.value || event.button > 0) return;
		event.preventDefault();
		const value = this.pointerValue(event);
		this.cursor = value;
		const handle = (event.target as Element).closest<SVGGElement>("[data-index]");
		if (handle && this.mode === "place") {
			const index = Number(handle.dataset.index);
			this.selected = index;
			this.dragging = { index, pointer: event.pointerId, solution: this.editsSolution };
			this.svgRef.value.setPointerCapture(event.pointerId);
			return;
		}
		this.act(value);
		if (this.mode === "place" && !this.editsSolution && this.selected >= 0) {
			this.dragging = { index: this.selected, pointer: event.pointerId, solution: false };
			this.svgRef.value.setPointerCapture(event.pointerId);
		}
	}

	private onPointerMove(event: PointerEvent) {
		if (!this.dragging || this.dragging.pointer !== event.pointerId) return;
		const value = this.pointerValue(event);
		if (this.dragging.solution) {
			const values = this.solutionMarks.map(mark => mark.value);
			if (values[this.dragging.index] === value) return;
			values[this.dragging.index] = value;
			this.writeSolution(values);
		} else {
			if (this.placed[this.dragging.index] === value) return;
			const placed = this.placed.slice();
			placed[this.dragging.index] = value;
			this.placed = placed;
		}
	}

	private onPointerUp(event: PointerEvent) {
		if (this.dragging?.pointer === event.pointerId) this.dragging = undefined;
	}

	private onKeyDown(event: KeyboardEvent) {
		if (!this.interactive) return;
		const step = this.snapStep > 0 ? this.snapStep : this.range.step;
		const { min, max } = this.range;
		if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
			event.preventDefault();
			const moved = Math.min(max, Math.max(min, snap(this.cursor + (event.key === "ArrowLeft" ? -step : step), step)));
			if (this.mode === "place" && this.selected >= 0 && !this.editsSolution && this.placed[this.selected] !== undefined) {
				const placed = this.placed.slice();
				placed[this.selected] = Math.min(max, Math.max(min, snap(placed[this.selected]! + (event.key === "ArrowLeft" ? -step : step), step)));
				this.placed = placed;
				this.cursor = placed[this.selected]!;
			} else this.cursor = moved;
		} else if (event.key === "Enter" || event.key === " ") {
			event.preventDefault();
			this.selected = -1;
			this.act(this.cursor);
		} else if (event.key === "Backspace" || event.key === "Delete") {
			event.preventDefault();
			this.undo();
		} else if (event.key === "Escape") {
			this.selected = -1;
		}
	}

	private Arc(from: number, to: number, label: string | undefined, index: number, className: string) {
		const x1 = this.x(from);
		const x2 = this.x(to);
		const height = Math.min(48, Math.max(16, Math.abs(x2 - x1) * 0.45));
		const mid = (x1 + x2) / 2;
		const direction = Math.sign(x2 - x1) || 1;
		return svg`<g class=${className}>
			<path class="arc" d=${`M ${x1} ${AXIS_Y - 4} Q ${mid} ${AXIS_Y - 4 - height * 2} ${x2} ${AXIS_Y - 4}`}></path>
			<path class="arrowhead" d=${`M ${x2} ${AXIS_Y - 4} l ${-6 * direction} -9 l ${4 * direction} 0 z`}></path>
			<text x=${mid} y=${AXIS_Y - 8 - height} text-anchor="middle">${label ?? (index >= 0 ? `${to - from >= 0 ? "+" : "−"}${this.format(Math.abs(to - from))}` : "")}</text>
		</g>`;
	}

	private Line() {
		const { min, max, step } = this.range;
		const minor = ticks(min, max, step);
		const labelStep = this.labelStep && this.labelStep > 0 ? this.labelStep : step * labelEvery((this.lineWidth - 2 * PAD) / Math.max(1, minor.length - 1), this.labelFormat === "fraction" ? 34 : 28);
		const labelled = new Set(ticks(min, max, labelStep).map(value => value.toPrecision(10)));
		const marks = marksOf(this.marks);
		const checked = this.parts !== undefined && !this.isSelfAssessment;
		const allCorrect = checked && this.parts!.every(Boolean);
		const solution = this.editsSolution ? this.solutionMarks : [];
		const targets = this.placeTargets;
		const description = this.msg(str`Number line from ${this.format(min)} to ${this.format(max)}`);
		return svg`<svg viewBox="0 0 ${this.lineWidth} 110" class=${classMap({ correct: checked && allCorrect, wrong: checked && !allCorrect })}
			role=${this.interactive ? "application" : "img"} aria-label=${description}
			aria-roledescription=${this.interactive ? this.msg("number line") : nothing}
			tabindex=${this.interactive ? 0 : -1} ${ref(this.svgRef)}
			@pointerdown=${this.onPointerDown} @pointermove=${this.onPointerMove} @pointerup=${this.onPointerUp} @pointercancel=${this.onPointerUp}
			@keydown=${this.onKeyDown}>
			<rect x="0" y="0" width=${this.lineWidth} height="110" fill="transparent"></rect>
			<g class="axis" aria-hidden="true">
				<line x1=${PAD - 10} x2=${this.lineWidth - PAD + 14} y1=${AXIS_Y} y2=${AXIS_Y}></line>
				<path d=${`M ${this.lineWidth - PAD + 18} ${AXIS_Y} l -9 -4.5 v 9 z`}></path>
				${minor.map(value => {
					const big = labelled.has(value.toPrecision(10));
					return svg`<line class=${big ? "" : "minor"} x1=${this.x(value)} x2=${this.x(value)} y1=${AXIS_Y - (big ? 8 : 5)} y2=${AXIS_Y + (big ? 8 : 5)}></line>
						${big ? svg`<text x=${this.x(value)} y=${AXIS_Y + 24} text-anchor="middle">${this.format(value)}</text>` : null}`;
				})}
			</g>
			${jumpsOf(this.jumps).map((jump, index) => this.Arc(jump.from, jump.to, jump.label, index, "given"))}
			${marks.map(mark => svg`<g class="mark" role="img" aria-label=${mark.label ? `${mark.label}` : this.format(mark.value)}>
				<circle cx=${this.x(mark.value)} cy=${AXIS_Y} r="5"></circle>
				${mark.label ? svg`<text class="mark-label" x=${this.x(mark.value)} y=${AXIS_Y - 12} text-anchor="middle">${mark.label}</text>` : null}
			</g>`)}
			${this.mode === "jumps" ? svg`<g class=${this.editsSolution ? "solution" : "answer"}>
				${(this.editsSolution ? solution.map(mark => mark.value) : this.path).map((value, index, list) => svg`
					${index > 0 ? this.Arc(list[index - 1], value, undefined, index, "") : null}
					<circle cx=${this.x(value)} cy=${AXIS_Y} r="4.5"></circle>`)}
			</g>` : nothing}
			${this.mode === "place" ? svg`<g class=${this.editsSolution ? "solution" : "answer"}>
				${(this.editsSolution ? solution.map(mark => mark.value as number | undefined) : this.placed).map((value, index) => value === undefined ? null : svg`
					<g class=${classMap({ handle: true, selected: this.selected === index })} data-index=${index} role="img"
						aria-label=${`${(this.editsSolution ? solution : targets)[index]?.label ?? this.msg(str`Point ${index + 1}`)}: ${this.format(value)}`}>
						<circle class="hit" cx=${this.x(value)} cy=${AXIS_Y} r="14"></circle>
						<circle class="dot" cx=${this.x(value)} cy=${AXIS_Y} r="6"></circle>
						${(this.editsSolution ? solution : targets)[index]?.label ? svg`<text class="mark-label" x=${this.x(value)} y=${AXIS_Y - 14} text-anchor="middle">${(this.editsSolution ? solution : targets)[index].label}</text>` : null}
					</g>`)}
			</g>` : nothing}
			${this.interactive ? svg`<path class="cursor" aria-hidden="true" d=${`M ${this.x(this.cursor)} ${AXIS_Y + 30} l -6 9 h 12 z`}></path>` : nothing}
		</svg>`;
	}

	private Status() {
		if (!this.interactive) return nothing;
		const targets = this.placeTargets.filter(target => target.label);
		let text = "";
		if (this.mode === "jumps") {
			const list = this.editsSolution ? this.solutionMarks.map(mark => mark.value) : this.path;
			text = list.length ? list.map(value => this.format(value)).join(" → ") : this.msg("Click the start, then each number the jumps go to.");
		} else if (targets.length && !this.editsSolution) {
			const next = targets.find((_, index) => this.placed[index] === undefined);
			text = next ? this.msg(str`Place ${next.label}.`) : "";
		} else if (this.editsSolution) {
			text = this.msg("Click the line to place the solution numbers.");
		}
		return html`<p class="status" aria-live="polite">${text}
			<span class="visually-hidden">${this.msg(str`Cursor at ${this.format(this.cursor)}. Arrow keys move it, Enter places, Backspace removes.`)}</span></p>
			<div class="controls">
				<button type="button" class="button small" @click=${() => this.undo()}>${this.mode === "jumps" ? this.msg("Undo jump") : this.msg("Remove point")}</button>
			</div>`;
	}

	private ReadFields() {
		const labelled = marksOf(this.marks).filter(mark => mark.label);
		if (!labelled.length) return this.editing ? html`<p class="helper">${this.msg("Add labelled marks, such as A = 2.5, below.")}</p>` : nothing;
		return html`<div class="read-fields">${labelled.map((mark, index) => {
			const correct = this.parts?.[index];
			return html`<label><b>${mark.label}</b> =
				<input class=${classMap({ field: true, correct: correct === true && !this.isSelfAssessment, wrong: correct === false && !this.isSelfAssessment })}
					type="text" inputmode="decimal" autocomplete="off" aria-label=${mark.label!} ?disabled=${this.locked}
					.value=${this.readAnswers[mark.label!] ?? ""}
					@input=${(event: Event) => {
						this.readAnswers = { ...this.readAnswers, [mark.label!]: (event.currentTarget as HTMLInputElement).value };
						this.showRequiredWarning(false);
					}} /></label>`;
		})}</div>`;
	}

	private AuthorPanel() {
		const marks = marksOf(this.marks).map(mark => (mark.label ? `${mark.label} = ${mark.value}` : String(mark.value))).join("\n");
		const jumps = jumpsOf(this.jumps).map(jump => `${jump.from} -> ${jump.to}${jump.label ? ` ${jump.label}` : ""}`).join("\n");
		const labels = this.solutionMarks.map(mark => mark.label ?? "").join("\n");
		return html`<div class="author" part="solution-editor">
			<span class="author-title">${this.mode === "display" ? this.msg("Figure") : this.msg("Number line and solution")}</span>
			<label>${this.msg("Marks shown (one per line, such as A = 2.5 or 4)")}
				<textarea class="field" rows="2" spellcheck="false" .value=${marks} @change=${(event: Event) => {
					const parsed = (event.currentTarget as HTMLTextAreaElement).value.split(/\r?\n/).flatMap(line => {
						const match = /^\s*(?:([^=]+?)\s*=\s*)?(\S+)\s*$/.exec(line);
						const value = match ? parseNumber(match[2]) : undefined;
						return value === undefined ? [] : [match![1] ? { value, label: match![1] } : value];
					});
					if (parsed.length) this.marks = parsed;
					else this.removeAttribute("marks");
				}}></textarea>
			</label>
			${this.mode === "display" || this.mode === "jumps" ? html`<label>${this.msg("Jumps shown (one per line, such as 3 -> 7 +4)")}
				<textarea class="field" rows="2" spellcheck="false" .value=${jumps} @change=${(event: Event) => {
					const parsed = (event.currentTarget as HTMLTextAreaElement).value.split(/\r?\n/).flatMap(line => {
						const match = /^\s*(\S+)\s*->\s*(\S+)(?:\s+(.+))?$/.exec(line);
						const from = match ? parseNumber(match[1]) : undefined;
						const to = match ? parseNumber(match[2]) : undefined;
						return from === undefined || to === undefined ? [] : [{ from, to, ...(match![3] ? { label: match![3].trim() } : {}) }];
					});
					if (parsed.length) this.jumps = parsed;
					else this.removeAttribute("jumps");
				}}></textarea>
			</label>` : nothing}
			${this.mode === "place" ? html`<label>${this.msg("Labels learners place (one per line, optional)")}
				<textarea class="field" rows="2" spellcheck="false" .value=${labels} @change=${(event: Event) => {
					const lines = (event.currentTarget as HTMLTextAreaElement).value.split(/\r?\n/).map(line => line.trim());
					const values = this.solutionMarks.map(mark => mark.value);
					this.solution = JSON.stringify(values.map((value, index) => (lines[index] ? { value, label: lines[index] } : value)));
				}}></textarea>
			</label>` : nothing}
		</div>`;
	}

	protected renderAnswer() {
		return html`<div class="line-wrap">
				${this.Line()}
				${this.mode === "read" ? this.ReadFields() : nothing}
				${this.Status()}
			</div>
			${this.editing ? this.AuthorPanel() : nothing}`;
	}

	protected renderResultDetail() {
		if (this.isSelfAssessment || !this.parts || this.parts.length < 2) return nothing;
		const correct = this.parts.filter(Boolean).length;
		return html`<p class="result-detail">${this.msg(str`${correct} of ${this.parts.length} parts are right.`)}</p>`;
	}
}

function labelEvery(spacing: number, minimum: number) {
	for (const every of [1, 2, 4, 5, 10, 20, 25, 50, 100]) if (spacing * every >= minimum) return every;
	return 200;
}
