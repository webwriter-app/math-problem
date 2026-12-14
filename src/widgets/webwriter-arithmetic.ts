import { str } from "@lit/localize";
import { registerQuizType } from "@webwriter/tasks/api";
import { css, html, nothing, type PropertyValues, type TemplateResult } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { classMap } from "lit/directives/class-map.js";
import { name as packageId } from "../../package.json";
import { usesDecimalComma } from "../components/answer-messages";
import { messageFor } from "../components/localization";
import { MathInput } from "../components/math-input";
import { MathTask, partialOption, passFailOption, selfAssessmentOption, ungradedOption } from "../components/math-task";
import ArithmeticIcon from "../icons/arithmetic.svg";
import { generateProblems, parseOperations, type Operation, type Problem, type Term } from "../model/arithmetic";
import { checkFormula, checkNumber } from "../model/check";
import { loadMath, mathReady } from "../model/expression";
import { formatFraction, formatNumber } from "../model/numbers";
import { newSeed } from "../model/random";

declare global {
	interface HTMLElementTagNameMap {
		"webwriter-arithmetic": WebwriterArithmetic;
	}
}

type Msg = { msg: WebwriterArithmetic["msg"] };

/** The operator signs: German schools write `·` and `:`, English ones `×` and `÷`. */
function symbols(locale: string): Record<Operation | "equals", string> {
	const german = locale.toLowerCase().startsWith("de");
	return { add: "+", subtract: "−", multiply: german ? "·" : "×", divide: german ? ":" : "÷", equals: "=" };
}

/** A number typed in the formula field as plain text: `\frac{3}{4}` as `3/4`, `2{,}5` as `2,5`. */
function numberText(latex: string) {
	return latex
		.replace(/\\frac\{(-?\d+)\}\{(\d+)\}/g, "$1/$2")
		.replace(/\{,\}/g, ",")
		.replace(/\\[,;! ]/g, "")
		.replace(/^\\left\((.*)\\right\)$/, "$1")
		.trim();
}

registerQuizType({
	packageId,
	widgetPosition: 60,
	section: "write",
	id: "webwriter-arithmetic",
	getName: (locale, translate = messageFor(locale)) => translate("Arithmetic practice"),
	icon: ArithmeticIcon,
	createInstance: () => {
		const element = document.createElement("webwriter-arithmetic");
		element.setAttribute("seed", String(newSeed()));
		return element;
	},
	applyTo: element => element.setAttribute("kind", "arithmetic"),
	subtypes: [{
		packageId,
		id: "webwriter-linear-equations",
		getName: (locale, translate = messageFor(locale)) => translate("Linear equations"),
		icon: ArithmeticIcon,
		createInstance: () => {
			const element = document.createElement("webwriter-arithmetic");
			element.setAttribute("seed", String(newSeed()));
			element.setAttribute("kind", "linear-equation");
			return element;
		},
		applyTo: element => element.setAttribute("kind", "linear-equation"),
		matches: element => element.localName === "webwriter-arithmetic" && element.getAttribute("kind") === "linear-equation",
	}],
	matches: element => element.localName === "webwriter-arithmetic",
});

/** A stable seed for markup without one: a hash of the settings, so the problems stay the same. */
function hashSeed(text: string) {
	let hash = 2166136261;
	for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
	return (hash >>> 0) % 999999 + 1;
}

/**
 * Generated arithmetic problems, as in H5P's Arithmetic Quiz: `count` sums, differences, products or quotients of
 * numbers from `min` to `max` (`kind="arithmetic"`), or linear equations to solve for x (`kind="linear-equation"`).
 * The problems come from `seed`, so the same markup always shows the same problems.
 */
@customElement("webwriter-arithmetic")
export class WebwriterArithmetic extends MathTask {
	static styles = [MathTask.styles, css`
		.problems {
			display: grid;
			grid-template-columns: repeat(auto-fill, minmax(min(100%, var(--problem-width, 12rem)), 1fr));
			gap: var(--sl-spacing-x-small, 0.5rem) var(--sl-spacing-large, 1.25rem);
			margin: 0;
			padding: 0;
			list-style: none;
			counter-reset: problem;
		}

		.problem {
			display: flex;
			flex-wrap: wrap;
			align-items: center;
			gap: 0.35rem;
			font-size: 1.1rem;
			font-variant-numeric: tabular-nums;

			&::before {
				counter-increment: problem;
				content: counter(problem) ".";
				min-inline-size: 1.6rem;
				color: var(--quiz-muted);
				font-size: var(--sl-font-size-small, 0.875rem);
			}
		}

		.term i {
			font-family: "Times New Roman", serif;
		}

		.number-field {
			inline-size: 5rem;
			min-block-size: 2.1rem;
			font-size: 1.05rem;
			text-align: center;
		}

		math-input {
			--math-input-width: 6rem;
		}

		.key {
			color: var(--math-success);
			font-weight: 600;
		}
	`];

	static scopedElements = { "math-input": MathInput };

	static options = {
		...MathTask.options,
		kind: {
			type: "select" as const,
			label: (widget: Msg) => widget.msg("Problems"),
			options: [
				{ value: "arithmetic", label: (widget: Msg) => widget.msg("Arithmetic") },
				{ value: "linear-equation", label: (widget: Msg) => widget.msg("Linear equations") },
			],
		},
		operations: {
			type: "select" as const,
			multiple: true,
			label: (widget: Msg) => widget.msg("Operations"),
			options: [
				{ value: "add", label: (widget: Msg) => widget.msg("Addition") },
				{ value: "subtract", label: (widget: Msg) => widget.msg("Subtraction") },
				{ value: "multiply", label: (widget: Msg) => widget.msg("Multiplication") },
				{ value: "divide", label: (widget: Msg) => widget.msg("Division") },
			],
		},
		equationType: {
			type: "select" as const,
			label: (widget: Msg) => widget.msg("Equation type"),
			options: [
				{ value: "basic", label: (widget: Msg) => widget.msg("Basic (x + 3 = 7, 4x = 12)") },
				{ value: "intermediate", label: (widget: Msg) => widget.msg("Intermediate (3x + 4 = 19)") },
				{ value: "advanced", label: (widget: Msg) => widget.msg("Advanced (5x + 2 = 3x + 8)") },
			],
		},
		min: { type: Number, label: (widget: Msg) => widget.msg("Numbers from") },
		max: { type: Number, label: (widget: Msg) => widget.msg("Numbers to") },
		count: { type: Number, min: 1, max: 50, label: (widget: Msg) => widget.msg("Number of problems") },
		answerInput: {
			type: "select" as const,
			label: (widget: Msg) => widget.msg("Answer field"),
			options: [
				{ value: "number", label: (widget: Msg) => widget.msg("Number") },
				{ value: "formula", label: (widget: Msg) => widget.msg("Formula") },
			],
		},
		gradingMethod: {
			type: "select" as const,
			label: (widget: Msg) => widget.msg("Grading Method"),
			options: [partialOption, passFailOption, selfAssessmentOption, ungradedOption],
		},
		allowNegative: { type: Boolean, label: (widget: Msg) => widget.msg("Allow negative results") },
		fractions: { type: Boolean, label: (widget: Msg) => widget.msg("Allow fractions as solutions") },
		newOnRetry: { type: Boolean, label: (widget: Msg) => widget.msg("New problems on Try again") },
	};

	override get options() {
		return this.declarationsWithout("options", this.kind === "linear-equation" ? ["operations", "allowNegative"] : ["equationType", "fractions"]);
	}

	static actions = {
		newProblems: { label: (widget: Msg) => widget.msg("New problems") },
	};

	/** `arithmetic` (default) or `linear-equation`. */
	@property({ type: String, reflect: true, useDefault: true })
	accessor kind: "arithmetic" | "linear-equation" = "arithmetic";

	/** The operations, space-separated: `add`, `subtract`, `multiply`, `divide`. Default `add`. */
	@property({ type: String, reflect: true, useDefault: true })
	accessor operations = "add";

	/** For linear equations: `basic` (default), `intermediate` or `advanced`. */
	@property({ type: String, attribute: "equation-type", reflect: true, useDefault: true })
	accessor equationType: "basic" | "intermediate" | "advanced" = "basic";

	/** The smallest number in the problems (for division and equations: of the factors and solutions). */
	@property({ type: Number, reflect: true, useDefault: true })
	accessor min = 1;

	/** The largest number in the problems (for `divide`: of the divisor and the quotient). */
	@property({ type: Number, reflect: true, useDefault: true })
	accessor max = 20;

	/** How many problems, 1 to 50. */
	@property({ type: Number, reflect: true, useDefault: true })
	accessor count = 10;

	/** The seed of the problems: the same seed and settings give the same problems. */
	@property({ type: Number, reflect: true })
	accessor seed: number | undefined;

	/** `number` (default) or `formula` (a formula field, such as for `x = 5/3`). */
	@property({ type: String, attribute: "answer-input", reflect: true, useDefault: true })
	accessor answerInput: "number" | "formula" = "number";

	/** Subtraction may give negative results. */
	@property({ type: Boolean, attribute: "allow-negative", reflect: true, useDefault: true })
	accessor allowNegative = false;

	/** Linear equations may have fractions as solutions. */
	@property({ type: Boolean, reflect: true, useDefault: true })
	accessor fractions = false;

	/** Try again gives a new set of problems instead of the same one. */
	@property({ type: Boolean, attribute: "new-on-retry", reflect: true, useDefault: true })
	accessor newOnRetry = false;

	/** `partial` (default; credit per problem), `pass-fail`, `self-assess` or `ungraded`. */
	@property({ type: String, attribute: "grading-method", reflect: true, useDefault: true })
	accessor gradingMethod: "partial" | "pass-fail" | "self-assess" | "ungraded" = "partial";

	@state() private accessor answers: string[] = [];
	@state() private accessor results: boolean[] | undefined;
	@state() private accessor attempt = 0;
	@state() private accessor mathLoaded = mathReady();

	connectedCallback() {
		super.connectedCallback();
		if (!this.mathLoaded) loadMath().then(() => (this.mathLoaded = true), () => {});
	}

	protected firstUpdated(changed: PropertyValues) {
		super.firstUpdated(changed);
		// An inserted widget gets a seed of its own, so that its problems stay the same.
		if (this.editing && this.seed === undefined) this.seed = newSeed();
	}

	/** Sets a new seed: new problems in the document. */
	newProblems() {
		if (!this.editing) return;
		this.seed = newSeed();
	}

	private get effectiveSeed() {
		const base = this.seed !== undefined && Number.isFinite(this.seed) ? Math.trunc(this.seed)
			: hashSeed([this.kind, this.operations, this.equationType, this.min, this.max, this.count].join("|"));
		return base + this.attempt * 7919;
	}

	private cache: { key: string; problems: Problem[] } | undefined;

	get problems(): Problem[] {
		const settings = {
			kind: this.kind === "linear-equation" ? "linear-equation" as const : "arithmetic" as const,
			operations: parseOperations(this.operations),
			min: Number.isFinite(this.min) ? this.min : 1,
			max: Number.isFinite(this.max) ? this.max : 20,
			count: this.count,
			seed: this.effectiveSeed,
			equationType: this.equationType,
			allowNegative: this.allowNegative,
			fractions: this.fractions,
		};
		const key = JSON.stringify(settings);
		if (this.cache?.key !== key) this.cache = { key, problems: generateProblems(settings) };
		return this.cache.problems;
	}

	private get formula() {
		return this.answerInput === "formula";
	}

	checkValidity() {
		const problems = this.problems;
		return (!this.formula || this.mathLoaded) && problems.some((_, index) => (this.answers[index] ?? "").trim() !== "");
	}

	private correct(problem: Problem, answer: string) {
		if (!answer.trim()) return false;
		const settings = { decimalComma: usesDecimalComma(this.locale), tolerance: 1e-9 };
		// A sum has to be answered with its value, not with the sum again: only equations take formulas.
		if (this.formula && this.kind === "linear-equation") return checkFormula(answer, String(problem.answer), settings).correct;
		return checkNumber(this.formula ? numberText(answer) : answer, String(problem.answer), settings).correct;
	}

	checkAnswer(detailedFeedback: boolean) {
		const problems = this.problems;
		const results = problems.map((problem, index) => this.correct(problem, this.answers[index] ?? ""));
		this.results = detailedFeedback ? results : undefined;
		const right = results.filter(Boolean).length;
		if (this.gradingMethod === "pass-fail") return right === results.length ? 1 : 0;
		return results.length ? right / results.length : 0;
	}

	reset() {
		this.answers = [];
		this.results = undefined;
	}

	protected retry() {
		if (this.newOnRetry) this.attempt++;
		super.retry();
	}

	protected willUpdate(changed: PropertyValues) {
		super.willUpdate(changed);
		const settings = ["kind", "operations", "equationType", "min", "max", "count", "seed", "allowNegative", "fractions"];
		if (settings.some(name => changed.has(name as keyof this)) && this.hasUpdated) this.reset();
	}

	private number(value: number) {
		return formatNumber(value, this.locale, 4);
	}

	private Term(term: Term) {
		if (term.kind === "number") return html`<span class="term">${term.value < 0 ? `(${this.number(term.value)})` : this.number(term.value)}</span>`;
		if (term.kind === "operator") return html`<span class="term" aria-hidden="true">${symbols(this.locale)[term.value]}</span>`;
		const coefficient = term.coefficient === 1 ? "" : term.coefficient === -1 ? "−" : this.number(term.coefficient);
		return html`<span class="term">${coefficient}<i>x</i></span>`;
	}

	/** A problem as screen readers say it. */
	private spoken(problem: Problem) {
		const words: Record<Operation | "equals", string> = {
			add: this.msg("plus"),
			subtract: this.msg("minus"),
			multiply: this.msg("times"),
			divide: this.msg("divided by"),
			equals: this.msg("equals"),
		};
		return problem.terms.map(term => (term.kind === "number" ? this.number(term.value)
			: term.kind === "operator" ? words[term.value]
			: `${term.coefficient === 1 ? "" : this.number(term.coefficient)} x`)).join(" ");
	}

	private Answer(problem: Problem, index: number) {
		const result = this.isSelfAssessment ? undefined : this.results?.[index];
		const state = result === undefined ? "" : result ? "correct" : "wrong";
		const label = this.kind === "linear-equation" ? this.msg(str`Solution of ${this.spoken(problem)}`) : this.msg(str`Result of ${this.spoken(problem)}`);
		const update = (value: string) => {
			const answers = this.answers.slice();
			answers[index] = value;
			this.answers = answers;
			this.showRequiredWarning(false);
		};
		if (this.formula) {
			return html`<math-input .value=${this.answers[index] ?? ""} label=${label} state=${state} ?disabled=${this.locked}
				@value-change=${(event: CustomEvent<string>) => update(event.detail)}></math-input>`;
		}
		return html`<input class=${classMap({ field: true, "number-field": true, correct: state === "correct", wrong: state === "wrong" })}
			type="text" inputmode=${this.kind === "linear-equation" || this.allowNegative ? "text" : "numeric"} autocomplete="off"
			aria-label=${label} ?disabled=${this.locked} .value=${this.answers[index] ?? ""}
			@input=${(event: Event) => update((event.currentTarget as HTMLInputElement).value)} />`;
	}

	protected renderAnswer(): TemplateResult {
		const problems = this.problems;
		const equation = this.kind === "linear-equation";
		return html`<ol class="problems" style=${equation ? "--problem-width: 17rem" : ""}>
				${problems.map((problem, index) => html`<li class="problem">
					${problem.terms.map(term => this.Term(term))}
					${equation ? html`<span class="term">, <i>x</i> =</span>` : html`<span class="term" aria-hidden="true">=</span>`}
					${this.Answer(problem, index)}
					${this.editing ? html`<span class="key">${this.fractions ? formatFraction(problem.answer, this.locale) : this.number(problem.answer)}</span>` : nothing}
				</li>`)}
			</ol>
			${this.editing ? html`<div class="author" part="solution-editor">
				<span class="helper">${this.msg("The solutions are shown in green. Learners see the same problems.")}</span>
				<div class="row"><button type="button" class="button small" @click=${() => this.newProblems()}>${this.msg("New problems")}</button></div>
			</div>` : nothing}`;
	}

	protected renderResultDetail() {
		if (!this.results || this.isSelfAssessment) return nothing;
		const right = this.results.filter(Boolean).length;
		return html`<p class="result-detail">${this.msg(str`${right} of ${this.results.length} problems are right.`)}</p>`;
	}
}
