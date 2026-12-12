import { css, html, nothing, type PropertyValues } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { classMap } from "lit/directives/class-map.js";
import { live } from "lit/directives/live.js";
import { reasonMessage, usesDecimalComma } from "../components/answer-messages";
import { encryptedProperty, encryptPlaintextAttributes } from "../components/encrypted-property";
import { MathElement } from "../components/localization";
import { MathInput } from "../components/math-input";
import { cardStyles } from "../components/styles";
import { checkFormula, checkNumber, type FormulaVerdict } from "../model/check";
import { loadMath, mathReady, tryParseMath } from "../model/expression";
import { jsonConverter, solutionText } from "../model/values";
import { domainOf } from "./webwriter-formula";

declare global {
	interface HTMLElementTagNameMap {
		"webwriter-math-blank": WebwriterMathBlank;
	}
}

type Msg = { msg: WebwriterMathBlank["msg"] };
type BlankType = "formula" | "number" | "choice" | "text";

/** Text answers compare without case, surrounding spaces and repeated spaces. */
function normalizeText(text: string) {
	return text.trim().replace(/\s+/g, " ").toLocaleLowerCase();
}

/**
 * An answer blank in the statement or a step of a `webwriter-math-problem`: a formula (`type="formula"`, the
 * default), a number, a choice from a list, or a short text. The problem checks it with its other blanks.
 */
@customElement("webwriter-math-blank")
export class WebwriterMathBlank extends MathElement {
	static styles = [cardStyles, css`
		:host {
			display: inline-flex;
			align-items: center;
			gap: 0.25rem;
			min-width: 0;
			max-width: 100%;
			margin: 0.1rem 0.15rem;
			padding: 0;
			border: none;
			border-radius: 0;
			background: none;
			vertical-align: middle;
			container-type: normal;
			font-weight: normal;
		}

		.field {
			min-block-size: 2rem;
			inline-size: var(--blank-width, 6rem);
			padding-inline: 0.4rem;
		}

		select.field {
			inline-size: auto;
			min-inline-size: 5rem;
		}

		.unit {
			inline-size: 4.5rem;
		}

		.author {
			display: inline-flex;
			align-items: center;
			gap: 0.25rem;
			padding: 0.1rem 0.3rem;
			border-style: dashed;
		}

		.type {
			color: var(--sl-color-primary-800, #075985);
			font-size: var(--sl-font-size-x-small, 0.75rem);
			text-transform: uppercase;
		}

		.mark {
			font-weight: 700;
		}

		.mark.correct {
			color: var(--math-success);
		}

		.mark.wrong {
			color: var(--math-danger);
		}

		.choices-editor {
			display: grid;
			gap: 0.2rem;
		}
	`];

	static scopedElements = { "math-input": MathInput };

	static options = {
		type: {
			type: "select" as const,
			label: (widget: Msg) => widget.msg("Answer type"),
			options: [
				{ value: "formula", label: (widget: Msg) => widget.msg("Formula") },
				{ value: "number", label: (widget: Msg) => widget.msg("Number") },
				{ value: "choice", label: (widget: Msg) => widget.msg("Choice") },
				{ value: "text", label: (widget: Msg) => widget.msg("Text") },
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
		unit: { type: "string" as const, label: (widget: Msg) => widget.msg("Unit") },
		width: { type: Number, min: 2, max: 40, label: (widget: Msg) => widget.msg("Width (characters)") },
		label: { type: "string" as const, label: (widget: Msg) => widget.msg("Name for screen readers") },
		unitGiven: { type: Boolean, label: (widget: Msg) => widget.msg("Show the unit instead of asking for it") },
		strictUnit: { type: Boolean, label: (widget: Msg) => widget.msg("Only this exact unit") },
		ordered: { type: Boolean, label: (widget: Msg) => widget.msg("Lists in this order") },
	};

	override get options() {
		const hidden: string[] = [];
		if (this.type === "choice" || this.type === "text") hidden.push("tolerance", "toleranceMode", "unit", "unitGiven", "strictUnit", "ordered");
		if (this.type === "number") hidden.push("ordered");
		if (!this.unit.trim()) hidden.push("unitGiven", "strictUnit");
		return this.declarationsWithout("options", hidden);
	}

	/** `formula` (default), `number`, `choice` or `text`. */
	@property({ type: String, reflect: true, useDefault: true })
	accessor type: "formula" | "number" | "choice" | "text" = "formula";

	/**
	 * The correct answer, obfuscated: a formula in LaTeX or plain text, a number, the text of the correct choice,
	 * or the correct text (several texts as a JSON array of strings).
	 */
	@property({ type: String, reflect: true, useDefault: true, converter: encryptedProperty })
	accessor solution: unknown = "";

	/** The options of `type="choice"`, as a JSON array of strings in the order shown: `["even", "odd", "neither"]`. */
	@property({ type: Array, reflect: true, converter: jsonConverter })
	accessor choices: unknown;

	/** Allowed deviation of a value: a number, or a percentage with `tolerance-mode="relative"`. */
	@property({ type: Number, reflect: true, useDefault: true })
	accessor tolerance = 0;

	/** `absolute` (default) or `relative` (`tolerance` in percent). */
	@property({ type: String, attribute: "tolerance-mode", reflect: true, useDefault: true })
	accessor toleranceMode: "absolute" | "relative" = "absolute";

	/** The unit of the solution, such as `m/s`. Learners type a unit unless `unit-given`. */
	@property({ type: String, reflect: true, useDefault: true })
	accessor unit = "";

	/** Shows `unit` after the field; learners type only the value in that unit. */
	@property({ type: Boolean, attribute: "unit-given", reflect: true, useDefault: true })
	accessor unitGiven = false;

	/** Accepts only `unit` itself, not other units that convert to it. */
	@property({ type: Boolean, attribute: "strict-unit", reflect: true, useDefault: true })
	accessor strictUnit = false;

	/** List answers have to be in the order of the solution. */
	@property({ type: Boolean, reflect: true, useDefault: true })
	accessor ordered = false;

	/** Ranges of variables for the equivalence check, as JSON such as `{"x": [0.5, 5]}`. */
	@property({ type: Object, reflect: true, converter: jsonConverter })
	accessor domain: unknown;

	/** The width of the field in characters. */
	@property({ type: Number, reflect: true })
	accessor width: number | undefined;

	/** The accessible name of the field, such as `x-coordinate of the vertex`. */
	@property({ type: String, reflect: true, useDefault: true })
	accessor label = "";

	/** Set by the problem: the answer cannot change after submitting. @internal */
	@property({ attribute: false })
	accessor locked = false;

	/** Set by the problem after checking: whether the answer is right; undefined before. @internal */
	@property({ attribute: false })
	accessor result: FormulaVerdict | undefined;

	@state() private accessor answer = "";
	@state() private accessor answerUnit = "";
	@state() private accessor editChoices = false;
	@state() private accessor mathLoaded = mathReady();

	connectedCallback() {
		super.connectedCallback();
		if (!this.mathLoaded) loadMath().then(() => (this.mathLoaded = true), () => {});
	}

	protected firstUpdated(changed: PropertyValues) {
		super.firstUpdated(changed);
		if (this.editing) encryptPlaintextAttributes(this);
	}

	get choiceList(): string[] {
		return Array.isArray(this.choices) ? this.choices.filter((choice): choice is string => typeof choice === "string") : [];
	}

	/** Whether learners have answered. */
	get filled() {
		return this.answer.trim() !== "";
	}

	/** Whether the blank can be checked: its formula checker has loaded. */
	get ready() {
		return this.type !== "formula" || this.mathLoaded;
	}

	/** Checks the answer against the solution. */
	evaluate(): FormulaVerdict {
		const solution = solutionText(this.solution);
		const settings = {
			tolerance: this.tolerance,
			toleranceMode: this.toleranceMode,
			unit: this.unit.trim() || undefined,
			answerUnit: this.unit.trim() ? (this.unitGiven ? this.unit : this.answerUnit) : undefined,
			strictUnit: this.strictUnit,
			ordered: this.ordered,
			domain: domainOf(this.domain),
			decimalComma: usesDecimalComma(this.locale),
		};
		switch (this.type) {
			case "number":
				return checkNumber(this.answer, solution, settings);
			case "choice":
				return { correct: this.answer !== "" && this.answer === solution };
			case "text": {
				let accepted: string[] = [solution];
				try {
					const parsed = JSON.parse(solution) as unknown;
					if (Array.isArray(parsed)) accepted = parsed.map(String);
				} catch {
					// A plain text solution.
				}
				return { correct: accepted.some(text => normalizeText(text) === normalizeText(this.answer)) };
			}
			default:
				return checkFormula(this.answer, solution, settings);
		}
	}

	clear() {
		this.answer = "";
		this.answerUnit = "";
		this.result = undefined;
	}

	private changed(value: string) {
		this.answer = value;
		this.dispatchEvent(new Event("blank-input", { bubbles: true, composed: true }));
	}

	private AuthorControl() {
		const solution = solutionText(this.solution);
		const set = (value: string) => {
			if (this.editing) this.solution = value;
		};
		let control;
		if (this.type === "formula") {
			const valid = !solution.trim() || !this.mathLoaded || tryParseMath(solution) !== undefined;
			control = html`<math-input .value=${solution} label=${this.msg("Solution")} state=${valid ? "" : "wrong"}
				@value-change=${(event: CustomEvent<string>) => set(event.detail)}></math-input>`;
		} else if (this.type === "choice") {
			const choices = this.choiceList;
			control = this.editChoices
				? html`<span class="choices-editor">
					<textarea class="field" rows=${Math.max(2, choices.length)} aria-label=${this.msg("Choices (one per line)")} .value=${choices.join("\n")}
						@change=${(event: Event) => {
							const list = (event.currentTarget as HTMLTextAreaElement).value.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
							this.choices = list;
						}}></textarea>
					<button type="button" class="button small" @click=${() => (this.editChoices = false)}>${this.msg("Done")}</button>
				</span>`
				: html`<select class="field" aria-label=${this.msg("Correct choice")} @change=${(event: Event) => set((event.currentTarget as HTMLSelectElement).value)}>
					<option value="" ?selected=${!solution}>${this.msg("Correct choice")}</option>
					${choices.map(choice => html`<option ?selected=${choice === solution} .value=${choice}>${choice}</option>`)}
				</select>
				<button type="button" class="button small text" @click=${() => (this.editChoices = true)}>${this.msg("Edit choices")}</button>`;
		} else {
			control = html`<input class="field" type="text" aria-label=${this.msg("Solution")} .value=${solution}
				@change=${(event: Event) => set((event.currentTarget as HTMLInputElement).value)} />`;
		}
		return html`<span class="author" part="solution-editor" title=${this.msg("Solution")}>
			<span class="type">${this.type === "formula" ? "ƒ" : this.type === "number" ? "#" : this.type === "choice" ? "▾" : "Aa"}</span>
			${control}${this.unit.trim() ? html`<span>${this.unit}</span>` : nothing}
		</span>`;
	}

	render() {
		if (this.editing) return this.AuthorControl();
		const state = this.result ? (this.result.correct ? "correct" : "wrong") : "";
		const label = this.label || this.msg("Answer");
		const width = this.width && this.width > 0 ? `--blank-width: ${Math.min(40, this.width) + 2}ch` : "";
		let field;
		if (this.type === "formula") {
			field = html`<math-input style=${width ? `--math-input-width: ${Math.min(40, this.width!) + 2}ch` : "--math-input-width: 6rem"} .value=${this.answer}
				label=${label} state=${state} ?disabled=${this.locked} @value-change=${(event: CustomEvent<string>) => this.changed(event.detail)}></math-input>`;
		} else if (this.type === "choice") {
			field = html`<select class=${classMap({ field: true, correct: state === "correct", wrong: state === "wrong" })} aria-label=${label}
				?disabled=${this.locked} @change=${(event: Event) => this.changed((event.currentTarget as HTMLSelectElement).value)}>
				<option value="" ?selected=${!this.answer}>?</option>
				${this.choiceList.map(choice => html`<option .value=${choice} ?selected=${choice === this.answer}>${choice}</option>`)}
			</select>`;
		} else {
			field = html`<input class=${classMap({ field: true, correct: state === "correct", wrong: state === "wrong" })} style=${width}
				type="text" inputmode=${this.type === "number" ? "decimal" : "text"} autocomplete="off" spellcheck="false" aria-label=${label}
				?disabled=${this.locked} .value=${live(this.answer)}
				@input=${(event: Event) => this.changed((event.currentTarget as HTMLInputElement).value)} />`;
		}
		const askUnit = this.unit.trim() && !this.unitGiven && (this.type === "formula" || this.type === "number");
		const reason = this.result && !this.result.correct ? reasonMessage(this.msg, this.result.reason) : undefined;
		return html`${field}
			${askUnit ? html`<input class=${classMap({ field: true, unit: true, correct: state === "correct", wrong: state === "wrong" })} type="text"
				autocomplete="off" spellcheck="false" aria-label=${this.msg("Unit")} placeholder=${this.msg("Unit")} ?disabled=${this.locked}
				.value=${live(this.answerUnit)} @input=${(event: Event) => {
					this.answerUnit = (event.currentTarget as HTMLInputElement).value;
					this.dispatchEvent(new Event("blank-input", { bubbles: true, composed: true }));
				}} />` : nothing}
			${this.unit.trim() && this.unitGiven ? html`<span>${this.unit}</span>` : nothing}
			${state ? html`<span class=${`mark ${state}`} title=${reason ?? ""} aria-label=${state === "correct" ? this.msg("Correct") : reason ?? this.msg("Incorrect")}>${state === "correct" ? "✓" : "✗"}</span>` : nothing}`;
	}
}
