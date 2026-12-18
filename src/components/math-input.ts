import { css, html, nothing, type PropertyValues } from "lit";
import { property, state } from "lit/decorators.js";
import { classMap } from "lit/directives/class-map.js";
import { live } from "lit/directives/live.js";
import { MathElement } from "./localization";
import { loadMathLive, mathfieldClass, type MathfieldElement } from "./mathlive";
import { cardStyles } from "./styles";

/** Symbols that the toolbar inserts: MathLive's placeholders `#@` (the selection) and `#?` (an empty box). */
const SYMBOLS: { latex: string; insert: string; label: (msg: MathInput["msg"]) => string }[] = [
	{ latex: "\\frac{a}{b}", insert: "\\frac{#@}{#?}", label: msg => msg("Fraction") },
	{ latex: "x^n", insert: "#@^{#?}", label: msg => msg("Power") },
	{ latex: "\\sqrt{x}", insert: "\\sqrt{#@}", label: msg => msg("Square root") },
	{ latex: "\\sqrt[n]{x}", insert: "\\sqrt[#?]{#@}", label: msg => msg("Root") },
	{ latex: "\\pi", insert: "\\pi", label: msg => msg("Pi") },
	{ latex: "\\cdot", insert: "\\cdot", label: msg => msg("Times") },
	{ latex: "\\le", insert: "\\le", label: msg => msg("Less than or equal to") },
	{ latex: "\\ge", insert: "\\ge", label: msg => msg("Greater than or equal to") },
];

const TOOLBAR_TEXT: Record<string, string> = {
	"\\frac{a}{b}": "a⁄b",
	"x^n": "xⁿ",
	"\\sqrt{x}": "√",
	"\\sqrt[n]{x}": "ⁿ√",
	"\\pi": "π",
	"\\cdot": "·",
	"\\le": "≤",
	"\\ge": "≥",
};

/**
 * A formula field: MathLive's editor once it has loaded, a text field before and if it cannot load. The value
 * is LaTeX (or the typed text, which the parser also reads). It sends `value-change` when the value changes.
 */
export class MathInput extends MathElement {
	static styles = [cardStyles, css`
		:host {
			display: inline-flex;
			flex-direction: column;
			gap: var(--sl-spacing-3x-small, 0.125rem);
			min-width: 0;
			max-width: 100%;
			padding: 0;
			border: none;
			background: none;
			container-type: normal;
			vertical-align: middle;
		}

		.wrap {
			display: flex;
			align-items: stretch;
			min-width: 0;
		}

		math-field,
		input {
			min-inline-size: var(--math-input-width, 10rem);
			max-inline-size: 100%;
		}

		math-field {
			display: block;
			padding: 0.2rem 0.5rem;
			font-size: 1.15em;
			border: 1px solid var(--math-input-border);
			border-radius: var(--math-radius);
			background: var(--math-input-surface);
			--selection-background-color: var(--sl-color-primary-100, color-mix(in srgb, var(--math-primary) 20%, var(--math-surface)));
			--caret-color: var(--math-primary);
			--primary: var(--math-primary);
			--placeholder-color: var(--quiz-muted);

			&:focus-within {
				outline: var(--sl-focus-ring-width, 3px) solid var(--sl-focus-ring-color, hsl(198.6 88.7% 48.4% / 40%));
				border-color: var(--sl-input-border-color-focus, #0ea5e9);
			}

			&.correct {
				border-color: var(--math-success);
				background: var(--math-success-soft);
			}

			&.wrong {
				border-color: var(--math-danger);
				background: var(--math-danger-soft);
			}

			&[read-only] {
				opacity: 0.95;
			}
		}

		math-field::part(placeholder) {
			color: var(--quiz-muted);
		}

		math-field::part(menu-toggle),
		math-field::part(virtual-keyboard-toggle) {
			display: none;
		}

		.toolbar {
			display: flex;
			flex-wrap: wrap;
			gap: 2px;
		}

		.toolbar button {
			min-inline-size: max(24px, 1.75rem);
			min-block-size: max(24px, 1.5rem);
			padding: 0 0.3rem;
			border: 1px solid var(--quiz-card-border);
			border-radius: var(--math-radius);
			background: var(--sl-color-neutral-50, var(--math-surface));
			color: var(--sl-color-neutral-700, CanvasText);
			font-family: "KaTeX_Main", "Times New Roman", serif;
			font-size: 0.95rem;
			line-height: 1;
			cursor: pointer;

			&:hover {
				background: var(--math-primary-soft);
				border-color: var(--sl-color-primary-300, #7dd3fc);
			}
		}

		:host([disabled]) .toolbar {
			display: none;
		}
	`];

	/** The formula as LaTeX. */
	@property({ type: String, attribute: false })
	accessor value = "";

	@property({ type: Boolean, reflect: true })
	accessor disabled = false;

	/** The accessible name of the field. */
	@property({ type: String })
	accessor label = "";

	@property({ type: String })
	accessor placeholder = "";

	/** `correct` or `wrong` after checking. */
	@property({ type: String })
	accessor state = "";

	/** A text field instead of the formula editor, such as for numbers. */
	@property({ type: Boolean })
	accessor plain = false;

	/** Shows buttons for fractions, powers, roots and other symbols. */
	@property({ type: Boolean })
	accessor toolbar = false;

	@state()
	private accessor ready = Boolean(mathfieldClass());

	connectedCallback() {
		super.connectedCallback();
		if (!this.plain && !this.ready) {
			loadMathLive(this.ownerDocument).then(() => {
				const Field = mathfieldClass();
				if (Field && !this.registry.get("math-field")) this.registry.define("math-field", Field);
				this.ready = true;
			}, () => {
				// The text field stays; the parser reads typed formulas too.
			});
		} else if (this.ready) {
			const Field = mathfieldClass();
			if (Field && !this.registry.get("math-field")) this.registry.define("math-field", Field);
		}
	}

	// In browsers without focusgroup, keep a single Tab stop in the symbol strip.
	private symbolIndex = 0;

	private handleSymbolKey(event: KeyboardEvent) {
		if ("focusGroup" in HTMLElement.prototype || event.altKey || event.ctrlKey || event.metaKey) return;
		const button = event.target as HTMLButtonElement;
		const buttons = [...(event.currentTarget as HTMLElement).querySelectorAll("button")];
		const index = buttons.indexOf(button);
		if (index < 0) return;
		const forward = button.matches(":dir(rtl)") ? -1 : 1;
		let next: number;
		switch (event.key) {
			case "ArrowRight": next = index + forward; break;
			case "ArrowLeft": next = index - forward; break;
			case "Home": next = 0; break;
			case "End": next = buttons.length - 1; break;
			default: return;
		}
		event.preventDefault();
		buttons[(next + buttons.length) % buttons.length].focus();
	}

	private get field(): MathfieldElement | null {
		return this.renderRoot.querySelector("math-field") as MathfieldElement | null;
	}

	focus(options?: FocusOptions) {
		(this.field ?? this.renderRoot.querySelector("input"))?.focus(options);
	}

	protected updated(changed: PropertyValues) {
		super.updated(changed);
		const field = this.field;
		if (!field) return;
		if (!field.dataset.configured) {
			field.dataset.configured = "";
			field.mathVirtualKeyboardPolicy = "manual";
			// MathLive keeps the menu only once the field is mounted, which can be after this update.
			const noMenu = () => {
				try {
					field.menuItems = [];
					return true;
				} catch {
					return false;
				}
			};
			if (!noMenu()) field.addEventListener("mount", noMenu, { once: true });
			field.popoverPolicy = "off";
			field.environmentPopoverPolicy = "off";
			field.smartMode = false;
		}
		if (field.getValue() !== this.value) field.setValue(this.value, { silenceNotifications: true });
		field.readOnly = this.disabled;
		field.setAttribute("aria-label", this.label);
		// MathLive reads its placeholder as LaTeX: plain text goes into \text{} so that its spaces stay.
		if (this.placeholder) field.placeholder = `\\text{${this.placeholder.replace(/\\/g, "").replace(/[{}$&#^_%~]/g, char => `\\${char}`)}}`;
	}

	private change(value: string) {
		if (value === this.value) return;
		this.value = value;
		this.dispatchEvent(new CustomEvent("value-change", { detail: value }));
	}

	private insert(latex: string) {
		const field = this.field;
		if (!field || this.disabled) return;
		field.executeCommand(["insert", latex, { focus: true, feedback: false, scrollIntoView: true }]);
		field.focus();
		this.change(field.getValue());
	}

	render() {
		const classes = classMap({ field: true, correct: this.state === "correct", wrong: this.state === "wrong" });
		const editor = this.ready && !this.plain
			? html`<math-field class=${classes} part="field"
				@input=${(event: Event) => {
					event.stopPropagation();
					this.change((event.currentTarget as MathfieldElement).getValue());
				}}
				@change=${(event: Event) => event.stopPropagation()}
			></math-field>`
			: html`<input class=${classes} part="field" type="text" autocomplete="off" spellcheck="false" autocapitalize="off"
				aria-label=${this.label || nothing} placeholder=${this.placeholder || nothing} ?disabled=${this.disabled}
				.value=${live(this.value)}
				@input=${(event: Event) => {
					event.stopPropagation();
					this.change((event.currentTarget as HTMLInputElement).value);
				}}
				@change=${(event: Event) => event.stopPropagation()}
			/>`;
		return html`<div class="wrap">${editor}</div>
			${this.toolbar && this.ready && !this.plain ? html`<div class="toolbar" role="toolbar" focusgroup="toolbar wrap"
				aria-label=${this.msg("Symbols")} @keydown=${this.handleSymbolKey}>
				${SYMBOLS.map((symbol, index) => html`<button type="button" title=${symbol.label(this.msg)}
					aria-label="${TOOLBAR_TEXT[symbol.latex]} ${symbol.label(this.msg)}"
					tabindex=${"focusGroup" in HTMLElement.prototype ? nothing : index === this.symbolIndex ? 0 : -1}
					@focus=${() => { this.symbolIndex = index; this.requestUpdate(); }}
					@pointerdown=${(event: Event) => event.preventDefault()}
					@click=${() => this.insert(symbol.insert)}>${TOOLBAR_TEXT[symbol.latex]}</button>`)}
			</div>` : nothing}`;
	}
}
