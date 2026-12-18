import { str } from "@lit/localize";
import { registerQuizType } from "@webwriter/tasks/api";
import { css, html, nothing, type PropertyValues } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { classMap } from "lit/directives/class-map.js";
import { ref } from "lit/directives/ref.js";
import { name as packageId } from "../../package.json";
import { encryptedProperty } from "../components/encrypted-property";
import { messageFor } from "../components/localization";
import { MathTask, partialOption, passFailOption, selfAssessmentOption, ungradedOption } from "../components/math-task";
import PlaceValueIcon from "../icons/place-value.svg";
import { parseNumber } from "../model/numbers";
import { jsonConverter, solutionText } from "../model/values";

declare global {
	interface HTMLElementTagNameMap {
		"webwriter-place-value": WebwriterPlaceValue;
	}
}

type Mode = "build" | "add" | "subtract" | "display";

const MAX_COLUMNS = 7;
const MAX_COUNTERS = 20;

registerQuizType({
	packageId,
	widgetPosition: 40,
	section: "arrange",
	id: "webwriter-place-value",
	getName: (locale, translate = messageFor(locale)) => translate("Place-value chart"),
	icon: PlaceValueIcon,
	createInstance: () => document.createElement("webwriter-place-value"),
	matches: element => element.localName === "webwriter-place-value" && element.getAttribute("mode") !== "display",
});

/** The digits of a whole number from the ones upwards, padded to `length`. */
function digitsOf(value: number, length: number): number[] {
	const digits = String(Math.abs(Math.trunc(value))).split("").reverse().map(Number);
	while (digits.length < length) digits.push(0);
	return digits;
}

/** The carries of written addition (or borrows of written subtraction), by column from the ones upwards. */
export function carriesOf(operands: number[], subtract: boolean, length: number): number[] {
	const carries = new Array<number>(length).fill(0);
	if (!subtract) {
		const digits = operands.map(value => digitsOf(value, length));
		let carry = 0;
		for (let column = 0; column < length; column++) {
			const sum = digits.reduce((total, row) => total + row[column], 0) + carry;
			carry = Math.floor(sum / 10);
			if (column + 1 < length) carries[column + 1] = carry;
		}
	} else {
		const [minuend, ...subtrahends] = operands.map(value => digitsOf(value, length));
		let borrow = 0;
		for (let column = 0; column < length; column++) {
			let difference = minuend[column] - subtrahends.reduce((total, row) => total + row[column], 0) - borrow;
			borrow = 0;
			while (difference < 0) {
				difference += 10;
				borrow++;
			}
			if (column + 1 < length) carries[column + 1] = borrow;
		}
	}
	return carries;
}

/**
 * A place-value chart with thousands, hundreds, tens and ones (up to millions). Learners show a number with
 * counters, bundling ten counters into one of the next column and unbundling one into ten (`mode="build"`), or
 * work out a written addition or subtraction digit by digit with its carries (`add`, `subtract`). With
 * `mode="display"` it shows counters as a figure.
 */
@customElement("webwriter-place-value")
export class WebwriterPlaceValue extends MathTask {
	static styles = [MathTask.styles, css`
		.chart {
			display: grid;
			grid-auto-flow: column;
			grid-auto-columns: minmax(max(4.5rem, 51px + 0.5rem), 1fr);
			border: 1px solid var(--sl-color-neutral-300, #d4d4d8);
			border-radius: var(--math-radius);
			overflow-x: auto;
		}

		.chart:focus-visible {
			outline: 2px solid var(--sl-color-primary-700, Highlight);
			outline-offset: 2px;
		}

		.column {
			display: grid;
			grid-template-rows: auto 1fr auto;
			min-block-size: 9rem;
			border-inline-start: 1px solid var(--sl-color-neutral-300, #d4d4d8);

			&:first-child {
				border-inline-start: none;
			}

			&:nth-child(3n + 1) .head { background: var(--math-primary-soft); }
			&:nth-child(3n + 2) .head { background: var(--math-success-soft); }
			&:nth-child(3n + 3) .head { background: var(--math-warning-soft); }
		}

		.head {
			padding: 0.25rem;
			text-align: center;
			font-weight: 600;
			border-block-end: 1px solid var(--sl-color-neutral-300, #d4d4d8);
		}

		.counters {
			display: flex;
			flex-wrap: wrap;
			align-content: flex-start;
			justify-content: center;
			gap: 3px;
			padding: 0.4rem;
		}

		.counter {
			inline-size: 1.05rem;
			block-size: 1.05rem;
			border-radius: 50%;
			background: var(--sl-color-primary-600, #0284c7);
		}

		.column.over .counters {
			background: var(--math-warning-soft);
		}

		.column-actions {
			display: grid;
			grid-template-columns: 1fr 1fr;
			gap: 2px;
			padding: 0.25rem;
			border-block-start: 1px dashed var(--sl-color-neutral-200, #e4e4e7);

			.button {
				min-block-size: max(24px, 1.6rem);
				min-inline-size: 24px;
				padding: 0;
			}

			.wide {
				grid-column: 1 / -1;
			}
		}

		.count {
			text-align: center;
			font-variant-numeric: tabular-nums;
			font-size: var(--sl-font-size-small, 0.875rem);
			color: var(--quiz-muted);
		}

		.value {
			margin: 0;
			font-variant-numeric: tabular-nums;
		}

		.written {
			display: inline-grid;
			grid-auto-rows: auto;
			gap: 2px;
			font-family: ui-monospace, "SFMono-Regular", Menlo, monospace;
			font-size: 1.35rem;
			font-variant-numeric: tabular-nums;
		}

		.row {
			display: grid;
			grid-template-columns: 1.6rem repeat(var(--columns), max(26px, 2.2rem));
			align-items: center;
			justify-items: center;
		}

		.row.headings {
			font-family: var(--ww-font-family, inherit);
			font-size: var(--sl-font-size-x-small, 0.75rem);
			font-weight: 600;
			color: var(--quiz-muted);
		}

		.row.carry input {
			inline-size: max(24px, 1.4rem);
			block-size: max(24px, 1.4rem);
			font-size: 0.8rem;
		}

		.row.result {
			border-block-start: 2px solid var(--sl-color-neutral-800, CanvasText);
			padding-block-start: 4px;
		}

		.written input {
			inline-size: max(24px, 2rem);
			block-size: max(24px, 2.2rem);
			padding: 0;
			text-align: center;
			font: inherit;
			border: 1px solid var(--math-input-border);
			border-radius: var(--math-radius);
			background: var(--math-input-surface);

			&.correct {
				border-color: var(--math-success);
				background: var(--math-success-soft);
			}

			&.wrong {
				border-color: var(--math-danger);
				background: var(--math-danger-soft);
			}
		}
	`];

	get #optionDefinitions() {
		return {
			...super.options,
			mode: {
				type: "select" as const,
				label: this.msg("Activity"),
				options: [
					{ value: "build", label: this.msg("Show a number") },
					{ value: "add", label: this.msg("Written addition") },
					{ value: "subtract", label: this.msg("Written subtraction") },
					{ value: "display", label: this.msg("Figure (no task)") },
				],
			},
			gradingMethod: {
				type: "select" as const,
				label: this.msg("Grading Method"),
				options: [partialOption(this.msg), passFailOption(this.msg), selfAssessmentOption(this.msg), ungradedOption(this.msg)],
			},
			columns: { type: "number" as const, min: 1, max: MAX_COLUMNS, label: this.msg("Columns") },
			canonical: { type: "checkbox" as const, label: this.msg("At most 9 counters per column") },
			checkCarries: { type: "checkbox" as const, label: this.msg("Check the carries") },
		};
	}

	override get options() {
		const hidden: string[] = [];
		if (this.mode === "display") hidden.push("gradingMethod", "points", "hideScoring", "rubric", "label", "canonical", "checkCarries");
		if (this.mode !== "build") hidden.push("canonical");
		if (this.mode !== "add" && this.mode !== "subtract") hidden.push("checkCarries");
		return this.visibleOptions(this.#optionDefinitions, hidden);
	}

	/** `build` (default), `add`, `subtract`, or `display` for a figure. */
	@property({ type: String, reflect: true, useDefault: true })
	accessor mode: "build" | "add" | "subtract" | "display" = "build";

	/** `partial` (default; credit per digit and carry), `pass-fail`, `self-assess` or `ungraded`. In `build` mode, the number is right or wrong. */
	@property({ type: String, attribute: "grading-method", reflect: true, useDefault: true })
	accessor gradingMethod: "partial" | "pass-fail" | "self-assess" | "ungraded" = "partial";

	/** The number of columns, from the ones up to the millions (1 to 7, default 4: thousands to ones). Written calculations add columns as their numbers need. */
	@property({ type: Number, reflect: true, useDefault: true })
	accessor columns = 4;

	/** The number to show in `build` mode, obfuscated. */
	@property({ type: String, reflect: true, useDefault: true, converter: encryptedProperty })
	accessor solution: unknown = "";

	/** The counters at the start, as JSON, from the highest column to the ones: `[1, 0, 12, 3]`. */
	@property({ type: Array, reflect: true, converter: jsonConverter })
	accessor start: unknown;

	/** In `build` mode, the number has to be shown with at most 9 counters per column (bundled). */
	@property({ type: Boolean, reflect: true, useDefault: true })
	accessor canonical = false;

	/** The numbers of `add` and `subtract`, as JSON: `[347, 285]`; the first minus the others in `subtract`. */
	@property({ type: Array, reflect: true, converter: jsonConverter })
	accessor operands: unknown;

	/** Also grades the carries (or borrows) that learners write above the result. */
	@property({ type: Boolean, attribute: "check-carries", reflect: true, useDefault: true })
	accessor checkCarries = false;

	@state() private accessor counts: number[] = [];
	@state() private accessor digits: string[] = [];
	@state() private accessor carries: string[] = [];
	@state() private accessor touched = false;
	@state() private accessor marks: { digits: (boolean | undefined)[]; carries: (boolean | undefined)[] } | undefined;
	@state() private accessor buildCorrect: boolean | undefined;

	protected get isTask() {
		return this.mode !== "display";
	}

	private get columnCount() {
		return Math.max(1, Math.min(MAX_COLUMNS, Math.round(this.columns) || 4));
	}

	/** Counters at the start, from the ones upwards. */
	private get startCounts(): number[] {
		const values = Array.isArray(this.start) ? this.start.map(value => Math.max(0, Math.min(MAX_COUNTERS * 2, Math.round(Number(value)) || 0))) : [];
		const counts = values.reverse();
		while (counts.length < this.columnCount) counts.push(0);
		return counts.slice(0, Math.max(this.columnCount, counts.length));
	}

	private get operandList(): number[] {
		const list = Array.isArray(this.operands) ? this.operands.map(Number).filter(value => Number.isInteger(value) && value >= 0 && value < 10 ** MAX_COLUMNS) : [];
		return list.length >= 2 ? list.slice(0, 4) : [347, 285];
	}

	private get result() {
		const [first, ...rest] = this.operandList;
		return this.mode === "subtract" ? first - rest.reduce((total, value) => total + value, 0) : first + rest.reduce((total, value) => total + value, 0);
	}

	/** Columns of a written calculation: as many as its numbers and the result need, at least `columns`. */
	private get writtenColumns() {
		const widest = Math.max(...this.operandList.map(value => String(value).length), String(Math.abs(this.result)).length);
		return Math.max(widest, Math.min(this.columnCount, MAX_COLUMNS));
	}

	private columnName(index: number) {
		const names = [this.msg("O"), this.msg("T"), this.msg("H"), this.msg("Th"), this.msg("TTh"), this.msg("HTh"), this.msg("M")];
		return names[index] ?? "";
	}

	private columnTitle(index: number) {
		const names = [this.msg("Ones"), this.msg("Tens"), this.msg("Hundreds"), this.msg("Thousands"), this.msg("Ten thousands"), this.msg("Hundred thousands"), this.msg("Millions")];
		return names[index] ?? "";
	}

	protected willUpdate(changed: PropertyValues) {
		super.willUpdate(changed);
		if (!this.hasUpdated || changed.has("mode") || changed.has("start") || changed.has("columns") || changed.has("operands")) this.reset();
	}

	private get value() {
		return this.counts.reduce((total, count, index) => total + count * 10 ** index, 0);
	}

	checkValidity() {
		if (this.mode === "build") return this.touched;
		if (this.mode === "add" || this.mode === "subtract") return this.digits.some(digit => digit.trim() !== "");
		return true;
	}

	protected get requiredWarningMessage() {
		return this.mode === "build" ? this.msg("Change the counters first.") : this.msg("Write the result first.");
	}

	checkAnswer(detailedFeedback: boolean) {
		if (this.mode === "build") {
			const target = parseNumber(solutionText(this.solution));
			const correct = target !== undefined && this.value === target && (!this.canonical || this.counts.every(count => count <= 9));
			this.buildCorrect = detailedFeedback ? correct : undefined;
			return correct ? 1 : 0;
		}
		const length = this.writtenColumns;
		const expected = digitsOf(this.result, length);
		const resultLength = String(Math.abs(this.result)).length;
		const digitMarks = expected.map((digit, index) => {
			const typed = (this.digits[index] ?? "").trim();
			// Leading zeros may be left empty.
			if (index >= resultLength) return typed === "" || typed === "0" ? undefined : false;
			return typed === String(digit);
		});
		const expectedCarries = carriesOf(this.operandList, this.mode === "subtract", length);
		const carryMarks = expectedCarries.map((carry, index) => {
			if (!this.checkCarries || index === 0) return undefined;
			const typed = (this.carries[index] ?? "").trim();
			if (carry === 0) return typed === "" || typed === "0" ? undefined : false;
			return typed === String(carry);
		});
		const parts = [...digitMarks, ...carryMarks].filter((mark): mark is boolean => mark !== undefined);
		this.marks = detailedFeedback ? { digits: digitMarks, carries: carryMarks } : undefined;
		if (!parts.length) return 0;
		const correct = parts.filter(Boolean).length;
		return this.gradingMethod === "pass-fail" ? (correct === parts.length ? 1 : 0) : correct / parts.length;
	}

	reset() {
		this.counts = this.startCounts;
		this.digits = [];
		this.carries = [];
		this.touched = false;
		this.marks = undefined;
		this.buildCorrect = undefined;
	}

	private changeCount(index: number, delta: number) {
		if (this.locked) return;
		const counts = this.counts.slice();
		counts[index] = Math.max(0, Math.min(MAX_COUNTERS, (counts[index] ?? 0) + delta));
		this.counts = counts;
		this.touched = true;
		this.showRequiredWarning(false);
	}

	/** Ten counters of a column become one of the next. */
	private bundle(index: number) {
		if (this.locked || (this.counts[index] ?? 0) < 10 || index + 1 >= this.counts.length) return;
		const counts = this.counts.slice();
		counts[index] -= 10;
		counts[index + 1] += 1;
		this.counts = counts;
		this.touched = true;
	}

	/** One counter of a column becomes ten of the column before. */
	private unbundle(index: number) {
		if (this.locked || index === 0 || (this.counts[index] ?? 0) < 1 || this.counts[index - 1] + 10 > MAX_COUNTERS) return;
		const counts = this.counts.slice();
		counts[index] -= 1;
		counts[index - 1] += 10;
		this.counts = counts;
		this.touched = true;
	}

	// Without counter buttons a wide chart needs its own keyboard scroll target.
	private readonly chartSize = new ResizeObserver(() => this.syncChartScroll());

	private readonly observeChart = (chart?: Element) => {
		this.chartSize.disconnect();
		if (chart) {
			this.chartSize.observe(chart);
			const column = chart.querySelector(".column");
			if (column) this.chartSize.observe(column);
		}
	};

	private syncChartScroll() {
		const chart = this.shadowRoot?.querySelector<HTMLElement>(".chart");
		if (!chart) return;
		if (chart.scrollWidth > chart.clientWidth && !chart.querySelector("button:enabled")) chart.tabIndex = 0;
		else chart.removeAttribute("tabindex");
	}

	protected updated(changed: PropertyValues) {
		super.updated(changed);
		this.syncChartScroll();
	}

	private Chart() {
		const columns = Array.from({ length: this.counts.length }, (_, i) => this.counts.length - 1 - i);
		const interactive = !this.locked && this.mode === "build";
		return html`<div ${ref(this.observeChart)} class="chart" role="group" aria-label=${this.msg("Place-value chart")}>
			${columns.map(index => {
				const count = this.counts[index] ?? 0;
				return html`<div class=${classMap({ column: true, over: count > 9 })} role="group" aria-label=${`${this.columnTitle(index)}: ${count}`}>
					<div class="head" title=${this.columnTitle(index)}>${this.columnName(index)}</div>
					<div class="counters" aria-hidden="true">${Array.from({ length: count }, () => html`<span class="counter"></span>`)}</div>
					${interactive ? html`<div class="column-actions">
						<button type="button" class="button small" aria-label=${this.msg(str`Remove a counter from ${this.columnTitle(index)}`)} ?disabled=${count === 0} @click=${() => this.changeCount(index, -1)}>−</button>
						<button type="button" class="button small" aria-label=${this.msg(str`Add a counter to ${this.columnTitle(index)}`)} ?disabled=${count >= MAX_COUNTERS} @click=${() => this.changeCount(index, 1)}>+</button>
						${index + 1 < this.counts.length ? html`<button type="button" class="button small wide" ?disabled=${count < 10} @click=${() => this.bundle(index)}
							title=${this.msg("Ten counters become one in the next column.")}>${this.msg("Bundle")} 10 → 1</button>` : nothing}
						${index > 0 ? html`<button type="button" class="button small wide" ?disabled=${count < 1 || (this.counts[index - 1] ?? 0) + 10 > MAX_COUNTERS} @click=${() => this.unbundle(index)}
							title=${this.msg("One counter becomes ten in the column before.")}>${this.msg("Unbundle")} 1 → 10</button>` : nothing}
					</div>` : html`<div class="count">${count}</div>`}
				</div>`;
			})}
		</div>
		${this.mode === "build" && !this.editing ? html`<p class="value" aria-live="polite">${this.msg(str`Counters show ${new Intl.NumberFormat(this.locale).format(this.value)}`)}</p>` : nothing}`;
	}

	private DigitInput(kind: "digits" | "carries", index: number) {
		const list = kind === "digits" ? this.digits : this.carries;
		const mark = this.isSelfAssessment ? undefined : this.marks?.[kind][index];
		const label = kind === "digits" ? this.msg(str`Result, ${this.columnTitle(index)}`) : this.msg(str`Carry, ${this.columnTitle(index)}`);
		return html`<input class=${classMap({ correct: mark === true, wrong: mark === false })} type="text" inputmode="numeric" maxlength="1"
			autocomplete="off" aria-label=${label} ?disabled=${this.locked} .value=${list[index] ?? ""}
			@input=${(event: Event) => {
				const input = event.currentTarget as HTMLInputElement;
				input.value = input.value.replace(/\D/g, "").slice(-1);
				const next = (kind === "digits" ? this.digits : this.carries).slice();
				next[index] = input.value;
				if (kind === "digits") this.digits = next;
				else this.carries = next;
				this.showRequiredWarning(false);
				// Written calculations go from right to left: on to the next column.
				if (input.value && kind === "digits") (input.parentElement?.querySelectorAll("input")[this.writtenColumns - index - 2] as HTMLInputElement | undefined)?.focus();
			}} />`;
	}

	private Written() {
		const length = this.writtenColumns;
		const columns = Array.from({ length }, (_, i) => length - 1 - i);
		const operator = this.mode === "subtract" ? "−" : "+";
		const operands = this.operandList;
		return html`<div class="written" style=${`--columns: ${length}`} role="group" aria-label=${this.mode === "subtract" ? this.msg("Written subtraction") : this.msg("Written addition")}>
			<div class="row headings" aria-hidden="true"><span></span>${columns.map(index => html`<span title=${this.columnTitle(index)}>${this.columnName(index)}</span>`)}</div>
			${operands.map((value, row) => {
				const digits = String(value).split("").reverse();
				return html`<div class="row" role="text" aria-label=${String(value)}>
					<span>${row > 0 ? operator : ""}</span>
					${columns.map(index => html`<span>${digits[index] ?? ""}</span>`)}
				</div>`;
			})}
			${this.checkCarries || !this.editing ? html`<div class="row carry">
				<span></span>${columns.map(index => (index === 0 || index >= length ? html`<span></span>` : this.DigitInput("carries", index)))}
			</div>` : nothing}
			<div class="row result"><span>=</span>${columns.map(index => this.DigitInput("digits", index))}</div>
		</div>`;
	}

	private AuthorPanel() {
		if (this.mode === "build" || this.mode === "display") {
			const start = this.startCounts.slice().reverse().join(" ");
			return html`<div class="author" part="solution-editor">
				<span class="author-title">${this.msg("Chart and solution")}</span>
				${this.mode === "build" ? html`<label>${this.msg("Number to show")}
					<input class="field" type="text" inputmode="numeric" .value=${solutionText(this.solution)}
						@change=${(event: Event) => (this.solution = (event.currentTarget as HTMLInputElement).value.trim())} />
				</label>` : nothing}
				<label>${this.msg("Counters at the start, from the highest column (such as 1 0 12 3)")}
					<input class="field" type="text" .value=${start} @change=${(event: Event) => {
						const values = (event.currentTarget as HTMLInputElement).value.trim().split(/[\s,;]+/).map(Number).filter(value => Number.isInteger(value) && value >= 0);
						if (values.length) this.start = values;
						else this.removeAttribute("start");
					}} />
				</label>
			</div>`;
		}
		return html`<div class="author" part="solution-editor">
			<span class="author-title">${this.msg("Numbers")}</span>
			<label>${this.mode === "subtract" ? this.msg("Numbers (the first minus the others)") : this.msg("Numbers to add")}
				<input class="field" type="text" .value=${this.operandList.join(" ")} @change=${(event: Event) => {
					const values = (event.currentTarget as HTMLInputElement).value.trim().split(/[\s,;+−-]+/).map(Number).filter(value => Number.isInteger(value) && value >= 0);
					if (values.length >= 2) this.operands = values;
				}} />
			</label>
			<span class="helper">${this.msg(str`Result: ${this.result}`)}</span>
			${this.mode === "subtract" && this.result < 0 ? html`<span class="error">${this.msg("The result is negative.")}</span>` : nothing}
		</div>`;
	}

	protected renderAnswer() {
		return html`${this.mode === "add" || this.mode === "subtract" ? this.Written() : this.Chart()}
			${this.editing ? this.AuthorPanel() : nothing}`;
	}

	protected renderResultDetail() {
		if (this.isSelfAssessment) return nothing;
		if (this.mode === "build" && this.buildCorrect === false && this.canonical && this.counts.some(count => count > 9)) {
			return html`<p class="result-detail">${this.msg("Bundle the columns with more than 9 counters.")}</p>`;
		}
		return nothing;
	}
}
