import { str } from "@lit/localize";
import { css, html, nothing, type PropertyValues } from "lit";
import { customElement, property } from "lit/decorators.js";
import { MathElement } from "../components/localization";
import { cardStyles } from "../components/styles";

declare global {
	interface HTMLElementTagNameMap {
		"webwriter-math-step": WebwriterMathStep;
	}
}

type Msg = { msg: WebwriterMathStep["msg"] };

/**
 * A step of the worked solution of a `webwriter-math-problem` (`kind="solution"`, the default), or a hint
 * (`kind="hint"`). The problem reveals its steps one at a time. A step with blanks is a faded worked example:
 * learners complete it.
 */
@customElement("webwriter-math-step")
export class WebwriterMathStep extends MathElement {
	static styles = [cardStyles, css`
		:host {
			display: block;
			margin-block: var(--sl-spacing-x-small, 0.5rem);
			padding: var(--sl-spacing-x-small, 0.5rem) var(--sl-spacing-small, 0.75rem);
			border: none;
			border-inline-start: 3px solid var(--sl-color-primary-400, #38bdf8);
			border-radius: 0;
			background: var(--sl-color-primary-50, #f0f9ff);
			container-type: normal;
		}

		:host([kind="hint"]) {
			border-inline-start-color: var(--sl-color-warning-400, #fbbf24);
			background: var(--sl-color-warning-50, #fffbeb);
		}

		:host(:state(concealed)) {
			display: none;
		}

		.head {
			color: var(--quiz-muted);
			font-size: var(--sl-font-size-x-small, 0.75rem);
			font-weight: 600;
			text-transform: uppercase;
			letter-spacing: 0.03em;
		}

		::slotted(:first-child) {
			margin-block-start: 0.25rem;
		}

		::slotted(:last-child) {
			margin-block-end: 0;
		}
	`];

	static options = {
		kind: {
			type: "select" as const,
			label: (widget: Msg) => widget.msg("Step type"),
			options: [
				{ value: "solution", label: (widget: Msg) => widget.msg("Solution step") },
				{ value: "hint", label: (widget: Msg) => widget.msg("Hint") },
			],
		},
	};

	/** `solution` (default) or `hint`. */
	@property({ type: String, reflect: true, useDefault: true })
	accessor kind: "solution" | "hint" = "solution";

	/** Set by the problem: whether learners see the step. @internal */
	@property({ attribute: false })
	accessor revealed = false;

	/** Set by the problem: the step's number among the steps of its kind. @internal */
	@property({ attribute: false })
	accessor number = 1;

	#internals = this.attachInternals();

	/** Whether learners see the step: in edit mode always, outside a problem always, otherwise when the problem reveals it. */
	private get visible() {
		return this.editing || this.revealed || !this.closest("webwriter-math-problem");
	}

	protected updated(changed: PropertyValues) {
		super.updated(changed);
		if (this.visible) this.#internals.states.delete("concealed");
		else this.#internals.states.add("concealed");
	}

	render() {
		const title = this.kind === "hint" ? this.msg(str`Hint ${this.number}`) : this.msg(str`Step ${this.number}`);
		return html`<div class="head" part="title">${title}</div>
			<div class="body" part="body" role=${this.visible ? "group" : nothing} aria-label=${title}><slot></slot></div>`;
	}
}
