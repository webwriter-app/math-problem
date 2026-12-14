import type { MsgFn } from "@lit/localize";
import { str } from "@lit/localize";
import { computed, signal } from "@webwriter/lit";
import { transaction } from "@webwriter/widget/transaction";
import {
	getQuizTypes,
	onQuizMembersChanged,
	onQuizTypesChanged,
	quizTypeOf,
	resultsOf,
	setQuizTaskConnected,
	taskGroupOf,
	tasksOf,
	type QuizTaskElement,
	type QuizType,
} from "@webwriter/tasks/api";
import { html, nothing, type CSSResultGroup, type PropertyValues, type TemplateResult } from "lit";
import { property, state } from "lit/decorators.js";
import { name as packageId } from "../../package.json";
import { encryptPlaintextAttributes } from "./encrypted-property";
import { MathElement } from "./localization";
import { cardStyles } from "./styles";

type Msg = { msg: MsgFn };

/** The grading method of self-assessment, as in @webwriter/tasks. */
export const selfAssessmentOption = {
	value: "self-assess",
	label: (widget: Msg) => widget.msg("Self-assessment"),
	description: (widget: Msg) => widget.msg("Score is based on self-check rubric items checked after submitting."),
} as const;

export const ungradedOption = {
	value: "ungraded",
	label: (widget: Msg) => widget.msg("Ungraded"),
	description: (widget: Msg) => widget.msg("Responses are recorded without scoring."),
} as const;

export const partialOption = {
	value: "partial",
	label: (widget: Msg) => widget.msg("Partial credit"),
	description: (widget: Msg) => widget.msg("Each correct part earns its share of the points."),
} as const;

export const passFailOption = {
	value: "pass-fail",
	label: (widget: Msg) => widget.msg("All or nothing"),
	description: (widget: Msg) => widget.msg("Full points only when every part is correct."),
} as const;

/**
 * The base of the maths tasks: the card of @webwriter/tasks with its frame (hint, prompt, answer, feedback), its
 * shared attributes, the `score` and `complete` signals, and the protocol through which the Task Results widget
 * of @webwriter/tasks finds, checks and resets tasks of any package.
 */
export abstract class MathTask extends MathElement implements QuizTaskElement {
	static styles: CSSResultGroup = [cardStyles];

	static signals = {
		/** Share of the points reached, 0 to 1; 0 until submitted and when ungraded. */
		score: { shape: "number", label: { _: "Score" } },
		/** Whether the task was submitted. */
		complete: { shape: "boolean", label: { _: "Submitted" } },
	};

	static options = {
		label: {
			type: "string" as const,
			label: (widget: Msg) => widget.msg("Task label"),
			placeholder: (widget: MathTask) => widget.defaultLabel,
		},
		points: { type: Number, min: 0, label: (widget: Msg) => widget.msg("Points") },
		hideScoring: { type: Boolean, label: (widget: Msg) => widget.msg("Hide scoring") },
		rubric: {
			type: "string" as const,
			multiline: true,
			label: (widget: Msg) => widget.msg("Self-check criteria"),
			description: (widget: Msg) => widget.msg("One criterion per line. Learners tick the ones they met after submitting."),
			hidden: (widget: MathTask) => !widget.isSelfAssessment,
		},
	};

	/** The label of the task in its top row. Without it, the label is the task's position in its group (`#1`, `#2`, ...). */
	@property({ type: String, reflect: true, useDefault: true })
	accessor label = "";

	/** The maximum score for this task, a number above 0. Partial credit is a share of it. */
	@property({ type: Number, reflect: true, useDefault: true })
	accessor points = 1;

	/** Hides the points of this task in its header and result; learners still see whether the answer is correct. */
	@property({ type: Boolean, attribute: "hide-scoring", reflect: true, useDefault: true })
	accessor hideScoring = false;

	/** Self-check criteria for `grading-method="self-assess"`, one per line. Learners tick the ones they met. */
	@property({ type: String, reflect: true, useDefault: true })
	accessor rubric = "";

	/** How the answer is graded. Each task declares its own methods; `self-assess` and `ungraded` exist in all. */
	abstract gradingMethod: string;

	@state() protected accessor score: number | undefined;
	@state() protected accessor submitted = false;
	@state() private accessor requiredWarning = false;
	@state() private accessor checkedRubric = new Set<number>();
	@state() private accessor hintSteps: Node[] = [];

	/** The task's own grading, also when it is a part of a problem, whatever its grading method. */
	#grade: ((detailedFeedback: boolean) => number) | undefined;

	/** Set by the problem that this widget is a part of: its answer is locked after the problem was submitted. */
	@state() private accessor partLocked = false;

	#scoreSignal = signal(0);
	#completeSignal = signal(false);

	/** The published signals that `static signals` declares. */
	signals = {
		score: computed(() => this.#scoreSignal.get()),
		complete: computed(() => this.#completeSignal.get()),
	};

	#internals = this.attachInternals();
	#unsubscribe: (() => void)[] = [];
	#observer = new MutationObserver(records => {
		if (records.some(record => record.target === this || record.target.parentNode === this || this.observesSubtree)) this.requestUpdate();
	});

	/** Whether a change deep inside the content renders the task again, as in a problem with blanks. */
	protected get observesSubtree() {
		return false;
	}

	constructor() {
		super();
		// Like @webwriter/tasks: self-assessment locks the answer and scores by the rubric; ungraded tasks have no `checkAnswer`.
		const proto = Object.getPrototypeOf(this) as { checkAnswer?: (detailedFeedback: boolean) => number };
		if (typeof proto.checkAnswer === "function") {
			const method = proto.checkAnswer;
			this.#grade = method;
			const assess = () => {
				method.call(this, false);
				return this.rubricShare ?? Number.NaN;
			};
			Object.defineProperty(this, "checkAnswer", {
				configurable: true,
				get: () => (this.isSelfAssessment ? assess : this.isUngraded ? undefined : method),
			});
		}
	}

	protected get isSelfAssessment() {
		return this.gradingMethod === selfAssessmentOption.value;
	}

	protected get isUngraded(): boolean {
		return this.gradingMethod === ungradedOption.value;
	}

	/**
	 * The problem whose statement or steps contain this widget. An interactive figure there, such as a
	 * coordinate plane to plot points in, is a part of the problem: the problem checks and scores it with its
	 * blanks, and it is not a task of its own.
	 */
	get problem(): HTMLElement | null {
		return this.parentElement?.closest<HTMLElement>("webwriter-math-problem") ?? null;
	}

	/** Whether this widget is graded as a part of a problem. */
	get isPart() {
		return this.isTask && this.problem !== null;
	}

	/** Whether learners have answered the part enough to check it. */
	get partFilled() {
		return this.checkValidity();
	}

	/** The share of the part that is right, 0 to 1, with the marks of detailed feedback. */
	gradePart(detailedFeedback: boolean): number {
		const share = this.#grade?.call(this, detailedFeedback) ?? 0;
		return Number.isFinite(share) ? Math.max(0, Math.min(1, share)) : 0;
	}

	/** Locks or unlocks the part's answer, as its problem is submitted or tried again. */
	lockPart(locked: boolean) {
		this.partLocked = locked;
	}

	/** Whether the element is a task now. A figure (`mode="display"`) is not: the Task Results widget skips it. */
	protected get isTask() {
		return true;
	}

	#registered = false;

	/** Joins or leaves the quiz of the Task Results widget when the element starts or stops being a task. */
	private syncRegistration() {
		const part = this.isConnected && this.isPart;
		if (part) this.#internals.states.add("part");
		else this.#internals.states.delete("part");
		const task = this.isConnected && this.isTask && !part;
		if (task || part) this.#internals.states.delete("display");
		else this.#internals.states.add("display");
		if (task === this.#registered) return;
		this.#registered = task;
		setQuizTaskConnected(this, task);
	}

	connectedCallback() {
		super.connectedCallback();
		this.#observer.observe(this, { childList: true, subtree: true, attributes: true, characterData: this.observesSubtree });
		this.#unsubscribe = [onQuizMembersChanged(() => this.requestUpdate()), onQuizTypesChanged(() => this.requestUpdate())];
		this.syncRegistration();
	}

	disconnectedCallback() {
		super.disconnectedCallback();
		this.#observer.disconnect();
		this.#unsubscribe.forEach(stop => stop());
		this.#unsubscribe = [];
		this.syncRegistration();
	}

	protected firstUpdated(changed: PropertyValues) {
		super.firstUpdated(changed);
		// Solutions that an import wrote in plain text are obfuscated once an author opens the document.
		if (this.editing) encryptPlaintextAttributes(this);
	}

	protected willUpdate(changed: PropertyValues) {
		super.willUpdate(changed);
		this.syncRegistration();
	}

	protected updated(changed: PropertyValues) {
		super.updated(changed);
		if (!this.editing && this.requiredWarning) this.#internals.states.add("task-required-warning");
		else this.#internals.states.delete("task-required-warning");
		if (changed.has("gradingMethod" as keyof this)) this.refreshDrawer();
		if (changed.has("rubric")) this.resetRubric();
		this.adoptPrompt();
	}

	/** A task inserted from the editor gets its paragraph without a slot. In edit mode, it becomes the prompt. */
	private adoptPrompt() {
		if (!this.editing || this.querySelector(":scope > [slot=prompt]")) return;
		const first = Array.from(this.children).find(child => child.slot !== "hint");
		if (first?.localName === "p" && !first.slot) first.slot = "prompt";
	}

	protected get hintElement() {
		return this.querySelector<HTMLElement>(":scope > webwriter-quiz-hint[slot=hint]");
	}

	protected get feedbackElement() {
		return this.querySelector<HTMLElement>(":scope > webwriter-quiz-feedback[slot=feedback]");
	}

	/** The task's position when the author has left its label empty. */
	get defaultLabel() {
		return `#${Math.max(0, taskGroupOf(this).indexOf(this)) + 1}`;
	}

	get maximumPoints() {
		return Number.isFinite(this.points) && this.points > 0 ? this.points : 1;
	}

	/** Whether learners have answered enough to check. The Task Results widget asks before it grades. */
	abstract checkValidity(): boolean;

	/** Clears the answer, as Try again and the Task Results widget's reset do. */
	abstract reset(): void;

	showRequiredWarning(show: boolean) {
		this.requiredWarning = show;
	}

	showScore(score: number | undefined, submitted = score !== undefined) {
		this.score = score;
		this.submitted = submitted;
		this.#completeSignal.set(Boolean(submitted));
		this.#scoreSignal.set(score !== undefined && this.maximumPoints > 0 ? Math.max(0, Math.min(1, score / this.maximumPoints)) : 0);
	}

	resetFeedback() {
		this.requiredWarning = false;
		this.resetRubric();
		this.hintSteps = [];
		this.showScore(undefined);
	}

	/** Shows the task to a learner who has to answer it: brings it into view and focuses it. */
	revealTask() {
		this.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
		this.renderRoot.querySelector<HTMLElement>(".card")?.focus({ preventScroll: true });
	}

	protected get requiredWarningMessage() {
		return this.msg("Answer the task first.");
	}

	/** Whether the answer is locked: after submitting (the task's or its problem's), and in edit mode. */
	protected get locked() {
		return this.editing || this.submitted || this.partLocked;
	}

	private resetRubric() {
		if (this.checkedRubric.size) this.checkedRubric = new Set();
	}

	private get rubricCriteria() {
		return this.rubric.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
	}

	private get rubricShare() {
		const count = this.rubricCriteria.length;
		return count ? this.checkedRubric.size / count : undefined;
	}

	private updateRubricScore() {
		const share = this.rubricShare;
		this.showScore(share === undefined ? undefined : share * this.maximumPoints, true);
		resultsOf(this)?.updateTaskScore?.(this, share);
	}

	/** Points as learners read them: rounded to one decimal, in the widget's language. */
	protected formatPoints(points: number) {
		return new Intl.NumberFormat(this.locale, { maximumFractionDigits: 1 }).format(points);
	}

	private pointsLabel(points: number) {
		return points === 1 ? this.msg("point") : this.msg("points");
	}

	/** Checks the answer outside a Task Results widget. */
	protected check() {
		if (this.editing || this.submitted) return;
		if (!this.checkValidity()) {
			this.showRequiredWarning(true);
			return;
		}
		this.showRequiredWarning(false);
		const share = (this as { checkAnswer?: (detailed: boolean) => number }).checkAnswer?.(true);
		if (share === undefined || !Number.isFinite(share)) this.showScore(undefined, true);
		else this.showScore(Math.max(0, Math.min(1, share)) * this.maximumPoints);
	}

	protected retry() {
		this.reset();
		this.resetFeedback();
	}

	private addHint = () => {
		if (!this.isConnected || !this.editing || this.hintElement) return;
		const hint = this.ownerDocument.createElement("webwriter-quiz-hint");
		hint.slot = "hint";
		const paragraph = this.ownerDocument.createElement("p");
		hint.append(paragraph);
		transaction(this, () => this.prepend(hint));
		this.placeCaret(paragraph);
	};

	private addFeedback = () => {
		if (!this.isConnected || !this.editing || this.feedbackElement) return;
		const feedback = this.ownerDocument.createElement("webwriter-quiz-feedback");
		feedback.slot = "feedback";
		const paragraph = this.ownerDocument.createElement("p");
		feedback.append(paragraph);
		transaction(this, () => this.append(feedback));
		this.placeCaret(paragraph);
	};

	private removePart(element: HTMLElement | null) {
		if (this.editing && element) transaction(this, () => element.remove());
	}

	/**
	 * The steps of the hint: its block children (paragraphs, lists, formulas), or the whole hint. Learners
	 * reveal them one by one. The steps are copies in the widget's shadow tree; the document stays as authored.
	 */
	private get hintStepSources(): Node[] {
		const hint = this.hintElement;
		if (!hint) return [];
		const blocks = Array.from(hint.children).filter(child => child.textContent?.trim() || child.querySelector("math, img, svg"));
		return blocks.length ? blocks : hint.textContent?.trim() ? [hint] : [];
	}

	private revealHint() {
		const sources = this.hintStepSources;
		const next = sources[this.hintSteps.length];
		if (!next) return;
		const copy = next === this.hintElement ? Object.assign(this.ownerDocument.createElement("p"), { textContent: next.textContent }) : next.cloneNode(true);
		if (copy instanceof Element) copy.removeAttribute("id");
		this.hintSteps = [...this.hintSteps, copy];
	}

	/**
	 * The entries of the type switcher, as in @webwriter/tasks: each type with its variants, or only the variants
	 * when a variant is the type's default.
	 */
	private get switchableTypes(): QuizType[] {
		return getQuizTypes().filter(type => !type.layoutOnly).flatMap(type => {
			const variants = type.subtypes ?? [];
			return variants.some(variant => variant.id === type.defaultSubtype) ? variants : [type, ...variants];
		});
	}

	/**
	 * Turns this task into a task of another type, from this package or another one such as the tasks package, as
	 * the type switcher of the tasks package does: the hint, prompt and feedback, the shared settings (`label`,
	 * `points`, `hide-scoring`, `rubric`, self-assessment) and `id`, `lang` and `dir` stay. One undo step.
	 */
	switchType(type: QuizType) {
		if (!this.isConnected || !this.editing || quizTypeOf(this) === type) return;
		const next = type.createInstance(this.locale) as HTMLElement;
		if (next.localName === this.localName) {
			transaction(this, () => {
				if (type.applyTo) type.applyTo(this);
				else for (const attribute of Array.from(next.attributes)) if (attribute.name !== "id") this.setAttribute(attribute.name, attribute.value);
			});
			return;
		}
		const kept = new Set(["prompt", "hint", "feedback"]);
		for (const child of Array.from(next.children)) if (kept.has(child.slot)) child.remove();
		const carried = Array.from(this.children).filter(child => kept.has(child.slot));
		next.prepend(...carried.filter(child => child.slot !== "feedback"));
		next.append(...carried.filter(child => child.slot === "feedback"));
		for (const attribute of ["id", "lang", "dir", "label", "points", "hide-scoring", "rubric"]) {
			const value = this.getAttribute(attribute);
			if (value !== null) next.setAttribute(attribute, value);
		}
		if (this.isSelfAssessment) next.setAttribute("grading-method", selfAssessmentOption.value);
		transaction(this, () => this.replaceWith(next));
	}

	private TypeSwitcher() {
		const types = this.switchableTypes;
		const type = quizTypeOf(this);
		const current = type?.subtypes?.find(variant => variant.id === type.defaultSubtype) ?? type;
		if (!current || types.length < 2) return nothing;
		const subjects = [
			{ label: this.msg("Arithmetic"), ids: ["webwriter-arithmetic", "webwriter-number-line", "webwriter-place-value", "webwriter-hundred-chart"] },
			{ label: this.msg("Algebra"), ids: ["webwriter-formula", "webwriter-linear-equations", "webwriter-math-problem"] },
			{ label: this.msg("Geometry"), ids: ["webwriter-geometry", "webwriter-coordinate-plane"] },
			{ label: this.msg("Analysis"), ids: ["webwriter-function-sketch"] },
		];
		const sections = [
			{ id: "select", label: this.msg("Select") },
			{ id: "write", label: this.msg("Write") },
			{ id: "arrange", label: this.msg("Arrange") },
			{ id: "speak", label: this.msg("Speak") },
			{ id: "show", label: this.msg("Draw") },
			{ id: undefined, label: this.msg("Other tasks") },
		];
		const byId = new Map(types.map(entry => [entry.id, entry]));
		const groups = subjects.map(({ label, ids }) => ({
			label,
			entries: ids.map(id => byId.get(id)).filter((entry): entry is QuizType => entry?.packageId === packageId),
		}));
		// Keep the interaction sections of other packages, including their variants.
		const grouped = new Set(groups.flatMap(group => group.entries));
		const other = types.filter(entry => !grouped.has(entry));
		const known = new Set(sections.map(section => section.id));
		const sectionOf = (entry: QuizType) => {
			const id = (entry.parentId ? getQuizTypes().find(family => family.id === entry.parentId)?.section : undefined) ?? entry.section;
			return known.has(id) ? id : undefined;
		};
		for (const { id, label } of sections) groups.push({ label, entries: other.filter(entry => sectionOf(entry) === id) });
		return html`<select class="type-switch" aria-label=${this.msg("Task type")} @change=${(event: Event) => {
			const select = event.currentTarget as HTMLSelectElement;
			const chosen = byId.get(select.value);
			if (chosen) this.switchType(chosen);
			if (this.isConnected) select.value = quizTypeOf(this)?.id ?? current.id;
		}}>
			${groups.map(({ label, entries }) => entries.length ? html`<optgroup label=${label}>
				${entries.map(entry => html`<option value=${entry.id} ?selected=${entry === current}>${entry.getName(this.locale)}</option>`)}
			</optgroup>` : nothing)}
		</select>`;
	}

	private Header() {
		const results = resultsOf(this);
		const graded = Boolean((this as { checkAnswer?: unknown }).checkAnswer);
		const label = this.label.trim();
		const showLabel = !results?.hideTaskTitle;
		const showScore = !this.hideScoring && (!graded || !results?.hidePoints);
		return html`<div class="quiz-header" part="header">
			${showLabel ? html`<span class="title" part="title">${label || this.defaultLabel}</span>` : nothing}
			${showLabel && graded && showScore ? html`<span aria-hidden="true">·</span>` : nothing}
			${showScore
				? graded
					? html`<span class="max-points">${this.formatPoints(this.maximumPoints)} ${this.pointsLabel(this.maximumPoints)}</span>`
					: html`<span class="badge not-graded">${this.msg("Not graded")}</span>`
				: nothing}
			${results && !this.editing && this.requiredWarning ? html`<span class="badge warning">${this.msg("Unanswered")}</span>` : nothing}
			${this.editing ? html`<span class="edit-buttons">
				${this.TypeSwitcher()}
				${this.hintElement ? nothing : html`<button type="button" class="button small text add-hint" @click=${this.addHint}>${this.msg("Add hint")}</button>`}
				${this.feedbackElement ? nothing : html`<button type="button" class="button small text add-feedback" @click=${this.addFeedback}>${this.msg("Add feedback")}</button>`}
			</span>` : nothing}
		</div>`;
	}

	private Hint() {
		const hint = this.hintElement;
		if (!hint) return nothing;
		if (this.editing) {
			return html`<div class="box hint-box" part="hint">
				<div class="box-head">${this.msg("Hint")}
					<span class="helper">${this.msg("Each paragraph is one step.")}</span>
					<button type="button" class="button small text" @click=${() => this.removePart(this.hintElement)}>${this.msg("Remove hint")}</button>
				</div>
				<slot name="hint"></slot>
			</div>`;
		}
		const total = this.hintStepSources.length;
		if (!total) return nothing;
		const shown = this.hintSteps.length;
		const label = shown === 0 ? (total > 1 ? this.msg(str`Hint (${total} steps)`) : this.msg("Hint"))
			: shown < total ? this.msg(str`Next hint (${shown + 1} of ${total})`) : "";
		return html`${shown ? html`<div class="box hint-box" part="hint" role="region" aria-label=${this.msg("Hint")} aria-live="polite">
				<div class="hint-steps selectable">${this.hintSteps}</div>
			</div>` : nothing}
			${label ? html`<div><button type="button" class="button small show-hint" @click=${() => this.revealHint()}>${label}</button></div>` : nothing}`;
	}

	private Actions() {
		const results = resultsOf(this);
		const graded = Boolean((this as { checkAnswer?: unknown }).checkAnswer);
		let anchor: TemplateResult | typeof nothing = nothing;
		if (results) {
			const tasks = tasksOf(results);
			const position = `${tasks.indexOf(this) + 1}/${tasks.length}`;
			anchor = html`<span class="task-progress">${this.msg(str`${position} tasks`)}</span>`;
		} else if (!this.submitted) {
			anchor = html`<button type="button" class="button primary check" ?disabled=${this.editing} @click=${() => this.check()}>
				${graded ? this.msg("Check") : this.msg("Submit")}
			</button>`;
		}
		return html`<div class="task-actions" part="actions">
			${anchor}
			${this.renderExtraActions()}
			${!results && this.submitted && !this.editing ? html`<button type="button" class="button retry" @click=${() => this.retry()}>${this.msg("Try again")}</button>` : nothing}
			${!results && !this.editing && this.requiredWarning ? html`<span class="unanswered" role="status">${this.requiredWarningMessage}</span>` : nothing}
		</div>`;
	}

	private RubricChecklist() {
		const criteria = this.rubricCriteria;
		if (this.editing || !this.isSelfAssessment || !this.submitted || !criteria.length) return nothing;
		return html`<div class="rubric-checklist" role="group" aria-labelledby="rubric-title">
			<div id="rubric-title" class="helper">${this.msg("Self-check")}</div>
			${criteria.map((criterion, index) => html`<label>
				<input type="checkbox" .checked=${this.checkedRubric.has(index)} @change=${(event: Event) => {
					const checked = new Set(this.checkedRubric);
					if ((event.currentTarget as HTMLInputElement).checked) checked.add(index);
					else checked.delete(index);
					this.checkedRubric = checked;
					this.updateRubricScore();
				}} />
				<span>${criterion}</span>
			</label>`)}
		</div>`;
	}

	private Result() {
		const score = this.score;
		if (this.editing || !this.submitted) return nothing;
		const detail = this.renderResultDetail();
		if (score === undefined) {
			return detail === nothing ? nothing : html`<div class="result" part="result" role="status">${detail}</div>`;
		}
		const [state, label] = this.isSelfAssessment ? ["self-assessment", this.msg("Self-assessment")]
			: score >= this.maximumPoints - 1e-9 ? ["correct", this.msg("Correct")]
			: score > 0 ? ["partial", this.msg("Partially correct")]
			: ["incorrect", this.msg("Incorrect")];
		const results = resultsOf(this);
		const points = !this.hideScoring && !results?.hidePoints
			? html`<span class="points">${this.msg(str`${this.formatPoints(score)} of ${this.formatPoints(this.maximumPoints)}`)} ${this.pointsLabel(this.maximumPoints)}</span>`
			: nothing;
		return html`<div class="result" part="result" data-state=${state} role="status">
			<div class="result-head"><span>${label}</span>${points}</div>
			${detail}
		</div>`;
	}

	private Feedback() {
		const feedback = this.feedbackElement;
		if (!feedback) return nothing;
		if (this.editing) {
			return html`<div class="box feedback-box" part="feedback">
				<div class="box-head">${this.msg("Feedback after checking")}
					<button type="button" class="button small text" @click=${() => this.removePart(this.feedbackElement)}>${this.msg("Remove feedback")}</button>
				</div>
				<slot name="feedback"></slot>
			</div>`;
		}
		if (!this.submitted) return nothing;
		return html`<div class="box feedback-box" part="feedback"><slot name="feedback"></slot></div>`;
	}

	/** The answer area. */
	protected abstract renderAnswer(): unknown;

	/** More buttons next to Check, such as a new set of problems. */
	protected renderExtraActions(): unknown {
		return nothing;
	}

	/** What the result says beyond correct or incorrect, such as which parts were right. */
	protected renderResultDetail(): TemplateResult | typeof nothing {
		return nothing;
	}

	/** Content between the prompt and the answer, such as the problem's statement. */
	protected renderBody(): unknown {
		return nothing;
	}

	render(): TemplateResult {
		if (this.isPart) {
			return html`<div class="part" part="part">
				${this.querySelector(":scope > [slot=prompt]") ? html`<div class="part-prompt"><slot name="prompt"></slot></div>` : nothing}
				<div class="answer" part="answer">${this.renderAnswer()}</div>
			</div>`;
		}
		if (!this.isTask) {
			return html`<figure class="figure" part="figure">
				${this.renderAnswer()}
				<figcaption><slot name="prompt"></slot></figcaption>
			</figure>`;
		}
		return html`<div class="card" part="card" tabindex="-1">
			${this.Header()}
			<div class="task-prompt" part="prompt"><slot name="prompt"></slot></div>
			${this.Hint()}
			${this.renderBody()}
			<div class="answer" part="answer">${this.renderAnswer()}</div>
			${this.Actions()}
			${this.RubricChecklist()}
			${this.Result()}
			${this.Feedback()}
		</div>`;
	}
}

export interface MathTask {
	checkAnswer?(detailedFeedback: boolean): number;
}
