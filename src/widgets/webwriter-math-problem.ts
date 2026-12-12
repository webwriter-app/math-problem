import { str } from "@lit/localize";
import { registerQuizType } from "@webwriter/tasks/api";
import { transaction } from "@webwriter/widget/transaction";
import { css, html, nothing, type PropertyValues } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { name as packageId } from "../../package.json";
import { messageFor } from "../components/localization";
import { MathTask, partialOption, passFailOption, selfAssessmentOption, ungradedOption } from "../components/math-task";
import ProblemIcon from "../icons/math-problem.svg";
import type { WebwriterMathBlank } from "./webwriter-math-blank";
import type { WebwriterMathStep } from "./webwriter-math-step";
import "./webwriter-math-blank";
import "./webwriter-math-step";

declare global {
	interface HTMLElementTagNameMap {
		"webwriter-math-problem": WebwriterMathProblem;
	}
}

type Msg = { msg: WebwriterMathProblem["msg"] };
type StepsMode = "stepwise" | "after-submit" | "open";

registerQuizType({
	packageId,
	widgetPosition: 15,
	section: "write",
	id: "webwriter-math-problem",
	getName: (locale, translate = messageFor(locale)) => translate("Problem with steps"),
	icon: ProblemIcon,
	createInstance: locale => {
		const translate = messageFor(locale);
		const element = document.createElement("webwriter-math-problem");
		const statement = document.createElement("p");
		statement.append(document.createElement("webwriter-math-blank"));
		const step = document.createElement("webwriter-math-step");
		step.append(Object.assign(document.createElement("p"), { textContent: translate("First step of the solution") }));
		element.append(statement, step);
		return element;
	},
	matches: element => element.localName === "webwriter-math-problem",
});

/**
 * A problem with answer blanks, hints and a worked solution, as in WeBWorK: a statement (paragraphs, formulas,
 * figures) with any number of `webwriter-math-blank` elements for formulas, numbers or choices, followed by
 * `webwriter-math-step` elements. Steps are revealed one at a time (`steps="stepwise"`), after submitting
 * (`after-submit`), or are open from the start (`open`). Steps with blanks make a faded worked example.
 */
@customElement("webwriter-math-problem")
export class WebwriterMathProblem extends MathTask {
	static styles = [MathTask.styles, css`
		.statement {
			display: block;
			line-height: 1.6;

			::slotted(p) {
				margin-block: 0.4rem;
			}
		}

		.step-actions {
			display: flex;
			flex-wrap: wrap;
			gap: var(--sl-spacing-x-small, 0.5rem);
		}
	`];

	static options = {
		...MathTask.options,
		gradingMethod: {
			type: "select" as const,
			label: (widget: Msg) => widget.msg("Grading Method"),
			options: [partialOption, passFailOption, selfAssessmentOption, ungradedOption],
		},
		steps: {
			type: "select" as const,
			label: (widget: Msg) => widget.msg("Steps"),
			options: [
				{ value: "stepwise", label: (widget: Msg) => widget.msg("One at a time") },
				{ value: "after-submit", label: (widget: Msg) => widget.msg("Solution after submitting") },
				{ value: "open", label: (widget: Msg) => widget.msg("All open (worked example)") },
			],
		},
	};

	static actions = {
		addStep: { label: (widget: Msg) => widget.msg("Add step") },
		addBlank: { label: (widget: Msg) => widget.msg("Add blank") },
	};

	/** `partial` (default; credit per blank), `pass-fail`, `self-assess` or `ungraded`. Without blanks, the problem is not graded. */
	@property({ type: String, attribute: "grading-method", reflect: true, useDefault: true })
	accessor gradingMethod: "partial" | "pass-fail" | "self-assess" | "ungraded" = "partial";

	/** How learners see the steps: `stepwise` (default, one at a time), `after-submit` (hints one at a time, the solution after submitting) or `open`. */
	@property({ type: String, reflect: true, useDefault: true })
	accessor steps: "stepwise" | "after-submit" | "open" = "stepwise";

	@state() private accessor revealedSteps = 0;
	@state() private accessor revealedHints = 0;
	@state() private accessor results: boolean[] | undefined;

	protected get observesSubtree() {
		return true;
	}

	constructor() {
		super();
		this.addEventListener("blank-input", () => this.showRequiredWarning(false));
		// The parts report no event of their own: a warning goes once their answers are complete.
		const answered = () => {
			if (!this.editing && this.checkValidity()) this.showRequiredWarning(false);
		};
		this.addEventListener("input", answered);
		this.addEventListener("pointerup", answered);
	}

	/** The blanks of the statement and the steps, in document order. */
	get blanks(): WebwriterMathBlank[] {
		return Array.from(this.querySelectorAll("webwriter-math-blank")).filter(blank => blank.closest("webwriter-math-problem") === this);
	}

	/**
	 * The interactive figures of the statement and the steps, such as a coordinate plane to plot points in or a
	 * number line to mark: parts that this problem checks and scores with its blanks.
	 */
	get parts(): MathTask[] {
		return Array.from(this.querySelectorAll("*")).filter((element): element is MathTask => element instanceof MathTask && element.isPart && element.problem === this);
	}

	get stepElements(): WebwriterMathStep[] {
		return Array.from(this.querySelectorAll<WebwriterMathStep>(":scope > webwriter-math-step"));
	}

	protected get isUngraded() {
		return this.gradingMethod === "ungraded" || (!this.editing && this.blanks.length === 0 && this.parts.length === 0);
	}

	/** Whether learners see a step now. */
	private visible(step: WebwriterMathStep, index: number, hintIndex: number) {
		if (this.editing || this.steps === "open") return true;
		if (this.steps === "stepwise") return index < this.revealedSteps;
		return step.kind === "hint" ? hintIndex < this.revealedHints : this.submitted;
	}

	/** Whether learners see an element now: outside steps, or in a step they see. */
	private isOpen(element: Element) {
		const step = element.closest("webwriter-math-step") as WebwriterMathStep | null;
		return !step || step.revealed || this.steps === "open";
	}

	/** The blanks learners can fill in now: those outside steps, and those in steps they see. */
	private get openBlanks() {
		return this.blanks.filter(blank => this.isOpen(blank));
	}

	checkValidity() {
		const open = this.openBlanks;
		return open.every(blank => blank.ready && blank.filled) && this.parts.filter(part => this.isOpen(part)).every(part => part.partFilled);
	}

	protected get requiredWarningMessage() {
		return this.blanks.some(blank => !blank.ready) ? this.msg("The formula checker is still loading.") : this.msg("Fill in all blanks first.");
	}

	/** Checks the blanks and the parts: each blank counts once, each part with the share of it that is right. */
	checkAnswer(detailedFeedback: boolean) {
		const blanks = this.blanks;
		const verdicts = blanks.map(blank => blank.evaluate());
		blanks.forEach((blank, index) => (blank.result = detailedFeedback ? verdicts[index] : undefined));
		const shares = [...verdicts.map(verdict => (verdict.correct ? 1 : 0)), ...this.parts.map(part => part.gradePart(detailedFeedback))];
		const results = shares.map(share => share >= 1 - 1e-9);
		this.results = detailedFeedback ? results : undefined;
		if (!shares.length) return 0;
		if (this.gradingMethod === "pass-fail") return results.every(Boolean) ? 1 : 0;
		return shares.reduce((sum, share) => sum + share, 0) / shares.length;
	}

	reset() {
		for (const part of this.parts) {
			part.reset();
			part.lockPart(false);
		}
		for (const blank of this.blanks) blank.clear();
		this.results = undefined;
		this.revealedSteps = 0;
		this.revealedHints = 0;
	}

	protected updated(changed: PropertyValues) {
		super.updated(changed);
		let solutions = 0;
		let hints = 0;
		this.stepElements.forEach((step, index) => {
			const hintIndex = hints;
			step.number = step.kind === "hint" ? ++hints : ++solutions;
			step.revealed = this.visible(step, index, hintIndex);
		});
		const locked = this.locked;
		for (const blank of this.blanks) {
			blank.locked = locked;
			if (!this.submitted && blank.result) blank.result = undefined;
		}
		for (const part of this.parts) part.lockPart(this.submitted);
	}

	/** Adds a solution step at the end, for authors. */
	addStep() {
		if (!this.editing) return;
		const step = this.ownerDocument.createElement("webwriter-math-step");
		const paragraph = this.ownerDocument.createElement("p");
		step.append(paragraph);
		const feedback = this.feedbackElement;
		transaction(this, () => this.insertBefore(step, feedback));
		this.placeCaret(paragraph);
	}

	/** Adds a blank at the end of the statement, for authors. */
	addBlank() {
		if (!this.editing) return;
		const blank = this.ownerDocument.createElement("webwriter-math-blank");
		const statement = Array.from(this.children).filter(child => child.localName === "p" && !child.slot).at(-1);
		transaction(this, () => {
			if (statement) statement.append(" ", blank);
			else {
				const paragraph = this.ownerDocument.createElement("p");
				paragraph.append(blank);
				const firstStep = this.stepElements[0] ?? this.feedbackElement;
				this.insertBefore(paragraph, firstStep);
			}
		});
	}

	private StepActions() {
		if (this.editing) {
			return html`<div class="step-actions">
				<button type="button" class="button small" @click=${() => this.addBlank()}>${this.msg("Add blank")}</button>
				<button type="button" class="button small" @click=${() => this.addStep()}>${this.msg("Add step")}</button>
			</div>`;
		}
		const steps = this.stepElements;
		if (!steps.length || this.steps === "open") return nothing;
		if (this.steps === "stepwise") {
			if (this.revealedSteps >= steps.length) return nothing;
			const next = steps[this.revealedSteps];
			// A revealed step with blanks has to be filled in before the next one.
			const previous = steps[this.revealedSteps - 1];
			const waiting = previous && Array.from(previous.querySelectorAll<WebwriterMathBlank>("webwriter-math-blank")).some(blank => !blank.filled) && !this.submitted;
			const label = next.kind === "hint" ? this.msg("Show hint") : this.revealedSteps === 0 ? this.msg("Show first step") : this.msg("Show next step");
			return html`<div class="step-actions">
				<button type="button" class="button small show-step" ?disabled=${waiting}
					title=${waiting ? this.msg("Fill in the blanks of this step first.") : nothing}
					@click=${() => (this.revealedSteps += 1)}>${label} (${this.revealedSteps + 1}/${steps.length})</button>
			</div>`;
		}
		const hints = steps.filter(step => step.kind === "hint");
		if (this.revealedHints >= hints.length) return nothing;
		return html`<div class="step-actions">
			<button type="button" class="button small show-step" @click=${() => (this.revealedHints += 1)}>
				${this.msg("Show hint")} (${this.revealedHints + 1}/${hints.length})
			</button>
		</div>`;
	}

	protected renderBody() {
		return html`<div class="statement selectable" part="statement"><slot></slot></div>`;
	}

	protected renderAnswer() {
		return this.StepActions();
	}

	protected renderResultDetail() {
		if (!this.results || this.isSelfAssessment || this.results.length < 2) return nothing;
		const right = this.results.filter(Boolean).length;
		const message = this.parts.length ? this.msg(str`${right} of ${this.results.length} parts are right.`) : this.msg(str`${right} of ${this.results.length} blanks are right.`);
		return html`<p class="result-detail">${message}</p>`;
	}
}
