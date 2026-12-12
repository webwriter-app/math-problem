import { str } from "@lit/localize";
import { registerQuizType } from "@webwriter/tasks/api";
import { css, html, nothing, type PropertyValues } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { classMap } from "lit/directives/class-map.js";
import { name as packageId } from "../../package.json";
import { encryptedProperty } from "../components/encrypted-property";
import { messageFor } from "../components/localization";
import { MathTask, partialOption, passFailOption, selfAssessmentOption, ungradedOption } from "../components/math-task";
import HundredChartIcon from "../icons/hundred-chart.svg";
import { jsonConverter, solutionJson } from "../model/values";

declare global {
	interface HTMLElementTagNameMap {
		"webwriter-hundred-chart": WebwriterHundredChart;
	}
}

type Msg = { msg: WebwriterHundredChart["msg"] };
type Mode = "mark" | "fill" | "display";

registerQuizType({
	packageId,
	widgetPosition: 50,
	section: "select",
	id: "webwriter-hundred-chart",
	getName: (locale, translate = messageFor(locale)) => translate("Hundred chart"),
	icon: HundredChartIcon,
	createInstance: () => document.createElement("webwriter-hundred-chart"),
	matches: element => element.localName === "webwriter-hundred-chart" && element.getAttribute("mode") !== "display",
});

function numberSet(value: unknown): Set<number> {
	return new Set(Array.isArray(value) ? value.map(Number).filter(Number.isInteger) : []);
}

/**
 * A hundred chart (1 to 100 in rows of ten, or any start and size). Learners mark numbers, such as all multiples
 * of 3 (`mode="mark"`), or fill in hidden numbers (`fill`). With `mode="display"` it is a figure with marked numbers.
 */
@customElement("webwriter-hundred-chart")
export class WebwriterHundredChart extends MathTask {
	static styles = [MathTask.styles, css`
		.card {
			container-type: inline-size;
		}

		.chart {
			display: grid;
			grid-template-columns: repeat(var(--per-row), minmax(0, 2.6rem));
			gap: 2px;
			justify-content: center;
			font-variant-numeric: tabular-nums;
		}

		.cell {
			display: grid;
			place-items: center;
			aspect-ratio: 1;
			padding: 0;
			border: 1px solid var(--sl-color-neutral-300, #d4d4d8);
			border-radius: 3px;
			background: var(--sl-color-neutral-0, #fff);
			color: inherit;
			font: inherit;
			/* Ten cells fit a narrow screen: the numbers shrink with the card. */
			font-size: clamp(0.6rem, 3cqi, 0.9rem);
			min-inline-size: 0;

			&:nth-child(10n + 5),
			&.fifth {
				border-inline-end-width: 2px;
			}
		}

		button.cell {
			cursor: pointer;

			&:hover:not(:disabled) {
				background: var(--sl-color-primary-50, #f0f9ff);
			}

			&:disabled {
				cursor: default;
			}
		}

		.cell.given {
			background: var(--sl-color-warning-200, #fde68a);
		}

		.cell[aria-pressed="true"] {
			background: var(--sl-color-primary-600, #0284c7);
			border-color: var(--sl-color-primary-700, #0369a1);
			color: var(--sl-color-neutral-0, #fff);
		}

		.cell.solution {
			outline: 2px dashed var(--sl-color-success-600, #16a34a);
			outline-offset: -4px;
		}

		.cell.correct {
			box-shadow: inset 0 0 0 3px var(--math-success);
		}

		.cell.wrong {
			box-shadow: inset 0 0 0 3px var(--math-danger);
		}

		.cell.missed {
			box-shadow: inset 0 0 0 3px var(--math-warning);
		}

		input.cell {
			inline-size: 100%;
			text-align: center;
			background: var(--sl-color-neutral-50, #fafafa);
			border-style: dashed;
		}
	`];

	static options = {
		...MathTask.options,
		mode: {
			type: "select" as const,
			label: (widget: Msg) => widget.msg("Activity"),
			options: [
				{ value: "mark", label: (widget: Msg) => widget.msg("Mark numbers") },
				{ value: "fill", label: (widget: Msg) => widget.msg("Fill in numbers") },
				{ value: "display", label: (widget: Msg) => widget.msg("Figure (no task)") },
			],
		},
		gradingMethod: {
			type: "select" as const,
			label: (widget: Msg) => widget.msg("Grading Method"),
			options: [partialOption, passFailOption, selfAssessmentOption, ungradedOption],
		},
		start: { type: Number, label: (widget: Msg) => widget.msg("First number") },
		size: { type: Number, min: 1, max: 400, label: (widget: Msg) => widget.msg("How many numbers") },
		perRow: { type: Number, min: 1, max: 20, label: (widget: Msg) => widget.msg("Numbers per row") },
	};

	override get options() {
		return this.declarationsWithout("options", this.mode === "display" ? ["gradingMethod", "points", "hideScoring", "rubric", "label"] : []);
	}

	/** `mark` (default), `fill`, or `display` for a figure. */
	@property({ type: String, reflect: true, useDefault: true })
	accessor mode: "mark" | "fill" | "display" = "mark";

	/** `partial` (default; wrong marks cancel right ones), `pass-fail`, `self-assess` or `ungraded`. */
	@property({ type: String, attribute: "grading-method", reflect: true, useDefault: true })
	accessor gradingMethod: "partial" | "pass-fail" | "self-assess" | "ungraded" = "partial";

	/** The first number of the chart. */
	@property({ type: Number, reflect: true, useDefault: true })
	accessor start = 1;

	/** How many numbers the chart shows (at most 400). */
	@property({ type: Number, reflect: true, useDefault: true })
	accessor size = 100;

	/** How many numbers stand in a row. */
	@property({ type: Number, attribute: "per-row", reflect: true, useDefault: true })
	accessor perRow = 10;

	/** Numbers shown highlighted, as JSON: `[5, 10, 15]`. */
	@property({ type: Array, reflect: true, converter: jsonConverter })
	accessor marked: unknown;

	/** Numbers that learners fill in (`fill` mode), as JSON: `[23, 47, 68]`. */
	@property({ type: Array, reflect: true, converter: jsonConverter })
	accessor missing: unknown;

	/** The numbers to mark in `mark` mode, as JSON (`[3, 6, 9]`), obfuscated. */
	@property({ type: String, reflect: true, useDefault: true, converter: encryptedProperty })
	accessor solution: unknown = "";

	@state() private accessor selection = new Set<number>();
	@state() private accessor typed: Record<number, string> = {};
	@state() private accessor checked = false;

	protected get isTask() {
		return this.mode !== "display";
	}

	private get numbers() {
		const size = Math.max(1, Math.min(400, Math.round(this.size) || 100));
		const start = Number.isFinite(this.start) ? Math.round(this.start) : 1;
		return Array.from({ length: size }, (_, i) => start + i);
	}

	private get solutionSet() {
		return numberSet(solutionJson(this.solution));
	}

	protected willUpdate(changed: PropertyValues) {
		super.willUpdate(changed);
		if (!this.hasUpdated || changed.has("mode")) this.reset();
	}

	checkValidity() {
		if (this.mode === "mark") return this.selection.size > 0;
		if (this.mode === "fill") return [...numberSet(this.missing)].some(value => (this.typed[value] ?? "").trim() !== "");
		return true;
	}

	protected get requiredWarningMessage() {
		return this.mode === "mark" ? this.msg("Mark at least one number.") : this.msg("Fill in the numbers first.");
	}

	checkAnswer(detailedFeedback: boolean) {
		this.checked = detailedFeedback;
		if (this.mode === "mark") {
			const solution = this.solutionSet;
			if (!solution.size) return 0;
			const hits = [...this.selection].filter(value => solution.has(value)).length;
			const wrong = this.selection.size - hits;
			if (this.gradingMethod === "pass-fail") return hits === solution.size && wrong === 0 ? 1 : 0;
			return Math.max(0, hits - wrong) / solution.size;
		}
		const hidden = [...numberSet(this.missing)].filter(value => this.numbers.includes(value));
		if (!hidden.length) return 0;
		const correct = hidden.filter(value => Number((this.typed[value] ?? "").trim()) === value && (this.typed[value] ?? "").trim() !== "").length;
		if (this.gradingMethod === "pass-fail") return correct === hidden.length ? 1 : 0;
		return correct / hidden.length;
	}

	reset() {
		this.selection = new Set();
		this.typed = {};
		this.checked = false;
	}

	private toggle(value: number) {
		if (this.editing && this.mode === "mark") {
			const solution = this.solutionSet;
			if (solution.has(value)) solution.delete(value);
			else solution.add(value);
			this.solution = JSON.stringify([...solution].sort((a, b) => a - b));
			return;
		}
		if (this.editing && this.mode === "fill") {
			const hidden = numberSet(this.missing);
			if (hidden.has(value)) hidden.delete(value);
			else hidden.add(value);
			this.missing = [...hidden].sort((a, b) => a - b);
			return;
		}
		if (this.editing && this.mode === "display") {
			const marked = numberSet(this.marked);
			if (marked.has(value)) marked.delete(value);
			else marked.add(value);
			this.marked = [...marked].sort((a, b) => a - b);
			return;
		}
		if (this.locked || this.mode !== "mark") return;
		const selection = new Set(this.selection);
		if (selection.has(value)) selection.delete(value);
		else selection.add(value);
		this.selection = selection;
		this.showRequiredWarning(false);
	}

	private Cell(value: number, index: number) {
		const marked = numberSet(this.marked);
		const hidden = numberSet(this.missing);
		const perRow = Math.max(1, Math.min(20, Math.round(this.perRow) || 10));
		const fifth = perRow === 10 && index % 10 === 4;
		const feedback = this.checked && !this.isSelfAssessment;
		if (this.mode === "fill" && hidden.has(value) && !this.editing) {
			const typed = (this.typed[value] ?? "").trim();
			const correct = typed !== "" && Number(typed) === value;
			return html`<input class=${classMap({ cell: true, fifth, correct: feedback && correct, wrong: feedback && !correct })}
				type="text" inputmode="numeric" autocomplete="off" aria-label=${this.msg(str`Missing number ${index + 1}`)}
				?disabled=${this.locked} .value=${this.typed[value] ?? ""}
				@input=${(event: Event) => {
					this.typed = { ...this.typed, [value]: (event.currentTarget as HTMLInputElement).value };
					this.showRequiredWarning(false);
				}} />`;
		}
		const solution = this.editing && this.mode === "mark" && this.solutionSet.has(value);
		const hiddenInEdit = this.editing && this.mode === "fill" && hidden.has(value);
		const pressed = this.mode === "mark" && !this.editing ? this.selection.has(value) : solution || hiddenInEdit;
		const inSolution = feedback && this.mode === "mark" ? this.solutionSet.has(value) : false;
		const clickable = this.editing || (this.mode === "mark" && !this.locked);
		const classes = {
			cell: true,
			fifth,
			given: marked.has(value),
			solution,
			correct: feedback && pressed && inSolution,
			wrong: feedback && pressed && !inSolution && this.mode === "mark",
			missed: feedback && !pressed && inSolution,
		};
		return clickable
			? html`<button type="button" class=${classMap(classes)} aria-pressed=${String(pressed)} @click=${() => this.toggle(value)}>${value}</button>`
			: html`<span class=${classMap(classes)} role="gridcell" aria-selected=${pressed || marked.has(value) ? "true" : "false"}>${value}</span>`;
	}

	protected renderAnswer() {
		const perRow = Math.max(1, Math.min(20, Math.round(this.perRow) || 10));
		const hint = this.editing
			? this.mode === "mark" ? this.msg("Click the numbers that learners have to mark.")
				: this.mode === "fill" ? this.msg("Click the numbers that learners have to fill in.")
				: this.msg("Click the numbers to highlight.")
			: "";
		return html`${hint ? html`<p class="helper">${hint}</p>` : nothing}
			<div class="chart" style=${`--per-row: ${perRow}`} role="group" aria-label=${this.msg("Hundred chart")}>
				${this.numbers.map((value, index) => this.Cell(value, index))}
			</div>`;
	}
}
