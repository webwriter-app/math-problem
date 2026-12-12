import { css, html, nothing, type PropertyValues } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { registerQuizType } from "@webwriter/tasks/api";
import { name as packageId } from "../../package.json";
import { reasonMessage, usesDecimalComma } from "../components/answer-messages";
import { encryptedProperty } from "../components/encrypted-property";
import { messageFor } from "../components/localization";
import { MathInput } from "../components/math-input";
import { MathTask, selfAssessmentOption, ungradedOption } from "../components/math-task";
import { latexToMathElement, loadMathLive } from "../components/mathlive";
import FormulaIcon from "../icons/formula.svg";
import { checkFormula, type FormulaVerdict } from "../model/check";
import { loadMath, mathReady, tryParseMath } from "../model/expression";
import { parseUnit } from "../model/units";
import { isRecord, jsonConverter, solutionText } from "../model/values";

declare global {
	interface HTMLElementTagNameMap {
		"webwriter-formula": WebwriterFormula;
	}
}

type Msg = { msg: WebwriterFormula["msg"] };

registerQuizType({
	packageId,
	widgetPosition: 10,
	section: "write",
	id: "webwriter-formula",
	getName: (locale, translate = messageFor(locale)) => translate("Formula"),
	icon: FormulaIcon,
	createInstance: () => document.createElement("webwriter-formula"),
	matches: element => element.localName === "webwriter-formula",
});

/** Variable ranges for sampling, such as `{"x": [0, 5]}`, read from the `domain` attribute. */
export function domainOf(value: unknown): Record<string, [number, number]> | undefined {
	if (!isRecord(value)) return undefined;
	const entries = Object.entries(value).filter((entry): entry is [string, [number, number]] => {
		const range = entry[1];
		return Array.isArray(range) && range.length === 2 && range.every(Number.isFinite) && range[0] < range[1];
	});
	return entries.length ? Object.fromEntries(entries) : undefined;
}

/**
 * A formula answer: learners type an expression, an equation, a number or a list in a formula field. The answer
 * is right when it is equivalent to `solution`: `2(x+1)` answers `2x+2`, `2x=8` answers `x=4`, and `4` answers
 * `x=4`. With `unit`, learners give a unit too, and any unit that converts to it counts.
 */
@customElement("webwriter-formula")
export class WebwriterFormula extends MathTask {
	static styles = [MathTask.styles, css`
		.formula-row {
			display: flex;
			flex-wrap: wrap;
			align-items: center;
			gap: var(--sl-spacing-x-small, 0.5rem);
		}

		.prefix {
			font-size: 1.15em;
		}

		.unit-field {
			inline-size: 7rem;
		}

		.given-unit {
			font-size: 1.05em;
		}
	`];

	static scopedElements = { "math-input": MathInput };

	static options = {
		...MathTask.options,
		gradingMethod: {
			type: "select" as const,
			label: (widget: Msg) => widget.msg("Grading Method"),
			options: [
				{
					value: "equivalent",
					label: (widget: Msg) => widget.msg("Equivalent formula"),
					description: (widget: Msg) => widget.msg("Any answer equal to the solution counts, such as 2(x+1) for 2x+2."),
				},
				selfAssessmentOption,
				ungradedOption,
			],
		},
		tolerance: { type: Number, min: 0, label: (widget: Msg) => widget.msg("Tolerance (±)") },
		toleranceMode: {
			type: "select" as const,
			label: (widget: Msg) => widget.msg("Tolerance type"),
			options: [
				{ value: "absolute", label: (widget: Msg) => widget.msg("Absolute (± value)") },
				{ value: "relative", label: (widget: Msg) => widget.msg("Relative (± %)") },
			],
		},
		unit: {
			type: "string" as const,
			label: (widget: Msg) => widget.msg("Unit"),
			description: (widget: Msg) => widget.msg("Such as m/s or cm². Any unit that converts to it counts."),
		},
		prefix: {
			type: "string" as const,
			label: (widget: Msg) => widget.msg("Before the field"),
			description: (widget: Msg) => widget.msg("A formula in LaTeX that stands before the answer, such as x ="),
		},
		unitGiven: { type: Boolean, label: (widget: Msg) => widget.msg("Show the unit instead of asking for it") },
		strictUnit: { type: Boolean, label: (widget: Msg) => widget.msg("Only this exact unit") },
		ordered: { type: Boolean, label: (widget: Msg) => widget.msg("Lists in this order") },
	};

	override get options() {
		return this.declarationsWithout("options", [
			...(this.isUngraded || this.isSelfAssessment ? ["tolerance", "toleranceMode", "strictUnit", "ordered"] : []),
			...(this.unit.trim() ? [] : ["unitGiven", "strictUnit"]),
		]);
	}

	/** `equivalent` (the default), `self-assess` or `ungraded`. */
	@property({ type: String, attribute: "grading-method", reflect: true, useDefault: true })
	accessor gradingMethod: "equivalent" | "self-assess" | "ungraded" = "equivalent";

	/**
	 * The correct answer in LaTeX or plain text (`2x+2`, `\frac{1}{2}`, `y=2x-1`, `x<3`, `2; -2` for a list, `3\,\mathrm{m/s}`).
	 * Obfuscated in the document; plain text is accepted and obfuscated when an author opens the document.
	 */
	@property({ type: String, reflect: true, useDefault: true, converter: encryptedProperty })
	accessor solution: unknown = "";

	/** Allowed deviation of a value: a number, or a percentage with `tolerance-mode="relative"`. */
	@property({ type: Number, reflect: true, useDefault: true })
	accessor tolerance = 0;

	/** `absolute` (default): `tolerance` is a value; `relative`: a percentage of the solution. */
	@property({ type: String, attribute: "tolerance-mode", reflect: true, useDefault: true })
	accessor toleranceMode: "absolute" | "relative" = "absolute";

	/** The unit of the solution, such as `m/s`. Learners type a unit in a field of its own unless `unit-given`. */
	@property({ type: String, reflect: true, useDefault: true })
	accessor unit = "";

	/** Shows `unit` after the field; learners type only the value in that unit. */
	@property({ type: Boolean, attribute: "unit-given", reflect: true, useDefault: true })
	accessor unitGiven = false;

	/** Accepts only `unit` itself, not other units that convert to it (such as `km/h` for `m/s`). */
	@property({ type: Boolean, attribute: "strict-unit", reflect: true, useDefault: true })
	accessor strictUnit = false;

	/** List answers have to be in the order of the solution. */
	@property({ type: Boolean, reflect: true, useDefault: true })
	accessor ordered = false;

	/** Ranges of variables for the equivalence check, as JSON such as `{"x": [0.5, 5]}`; otherwise -2 to 2. */
	@property({ type: Object, reflect: true, converter: jsonConverter })
	accessor domain: unknown;

	/** LaTeX shown before the field, such as `x =` or `f'(x) =`. */
	@property({ type: String, reflect: true, useDefault: true })
	accessor prefix = "";

	@state() private accessor answer = "";
	@state() private accessor answerUnit = "";
	@state() private accessor verdict: FormulaVerdict | undefined;
	@state() private accessor mathLoaded = mathReady();

	connectedCallback() {
		super.connectedCallback();
		if (!this.mathLoaded) loadMath().then(() => (this.mathLoaded = true), () => {});
		loadMathLive(this.ownerDocument).then(() => this.requestUpdate(), () => {});
	}

	private get settings() {
		return {
			tolerance: this.tolerance,
			toleranceMode: this.toleranceMode,
			unit: this.unit.trim() || undefined,
			answerUnit: this.unit.trim() ? (this.unitGiven ? this.unit : this.answerUnit) : undefined,
			strictUnit: this.strictUnit,
			ordered: this.ordered,
			domain: domainOf(this.domain),
			decimalComma: usesDecimalComma(this.locale),
		};
	}

	checkValidity() {
		return this.answer.trim() !== "" && this.mathLoaded;
	}

	protected get requiredWarningMessage() {
		return this.mathLoaded ? this.msg("Answer the task first.") : this.msg("The formula checker is still loading.");
	}

	checkAnswer(detailedFeedback: boolean) {
		const verdict = checkFormula(this.answer, solutionText(this.solution), this.settings);
		this.verdict = detailedFeedback ? verdict : undefined;
		return verdict.correct ? 1 : 0;
	}

	reset() {
		this.answer = "";
		this.answerUnit = "";
		this.verdict = undefined;
	}

	protected updated(changed: PropertyValues) {
		super.updated(changed);
		if (changed.has("submitted") && !this.submitted) this.verdict = undefined;
	}

	private setSolution(value: string) {
		if (!this.editing) return;
		this.solution = value;
	}

	private Prefix() {
		const prefix = this.prefix.trim();
		if (!prefix) return nothing;
		return html`<span class="prefix" aria-hidden="true">${latexToMathElement(prefix, this.ownerDocument) ?? prefix}</span>`;
	}

	private AuthorPanel() {
		const solution = solutionText(this.solution);
		const valid = !solution.trim() || !this.mathLoaded || tryParseMath(solution) !== undefined;
		const unitValid = !this.unit.trim() || parseUnit(this.unit) !== undefined;
		return html`<div class="author" part="solution-editor">
			<span class="author-title">${this.msg("Solution")}</span>
			<div class="formula-row">
				${this.Prefix()}
				<math-input toolbar .value=${solution} label=${this.msg("Solution")} @value-change=${(event: CustomEvent<string>) => this.setSolution(event.detail)}></math-input>
				${this.unit.trim() ? html`<span class="given-unit">${this.unit}</span>` : nothing}
			</div>
			${valid ? nothing : html`<span class="error" role="alert">${this.msg("The solution is not a valid formula.")}</span>`}
			${unitValid ? nothing : html`<span class="error" role="alert">${this.msg("The unit is not known.")}</span>`}
			${this.isUngraded ? html`<span class="helper">${this.msg("This task is ungraded.")}</span>` : nothing}
		</div>`;
	}

	protected renderAnswer() {
		const state = this.verdict ? (this.verdict.correct ? "correct" : "wrong") : "";
		const askUnit = this.unit.trim() && !this.unitGiven;
		return html`
			<div class="formula-row">
				${this.Prefix()}
				<math-input toolbar part="input" .value=${this.answer} label=${this.msg("Answer")} placeholder=${this.editing ? this.msg("Learners answer here") : ""}
					?disabled=${this.locked} state=${state}
					@value-change=${(event: CustomEvent<string>) => {
						this.answer = event.detail;
						if (this.answer.trim()) this.showRequiredWarning(false);
					}}></math-input>
				${askUnit ? html`<input class="field unit-field ${state}" part="unit" type="text" autocomplete="off" spellcheck="false"
					aria-label=${this.msg("Unit")} placeholder=${this.msg("Unit")} ?disabled=${this.locked} .value=${this.answerUnit}
					@input=${(event: Event) => (this.answerUnit = (event.currentTarget as HTMLInputElement).value)} />` : nothing}
				${this.unit.trim() && this.unitGiven ? html`<span class="given-unit">${this.unit}</span>` : nothing}
			</div>
			${this.editing ? this.AuthorPanel() : nothing}`;
	}

	protected renderResultDetail() {
		const message = this.verdict && !this.verdict.correct ? reasonMessage(this.msg, this.verdict.reason) : undefined;
		return message ? html`<p class="result-detail">${message}</p>` : nothing;
	}
}
