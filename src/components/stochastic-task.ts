import { transaction } from "@webwriter/widget/transaction";
import { css, html, nothing, type PropertyValues } from "lit";
import { property, state } from "lit/decorators.js";
import { live } from "lit/directives/live.js";
import { formatNumber, parseNumber } from "../model/numbers";
import { acceptsNumber } from "../model/stochastics";
import { MathTask, partialOption, passFailOption, selfAssessmentOption, ungradedOption } from "./math-task";

export const words = (value: string) => new Set(value.trim().split(/\s+/).filter(Boolean));
export type Choices = Record<string, string>;
export type Answers = Map<string, number | number[]>;

/** Shared number fields, author controls and scoring for experiments and statistics. */
export abstract class StochasticTask extends MathTask {
	static styles = [MathTask.styles, css`
		.answer, .part, .figure { min-inline-size: 0; font-variant-numeric: tabular-nums; }
		.answer { overflow-wrap: anywhere; }
		.row, .controls, .summary, .entry {
			display: flex;
			flex-wrap: wrap;
			align-items: center;
			gap: .5rem;
		}
		.controls { justify-content: center; }
		.author { gap: .5rem; }
		.author summary { cursor: pointer; color: var(--math-primary); font-weight: 600; }
		.author details[open] > * + * { margin-block-start: .5rem; }
		.author .type-switch { margin-inline-start: auto; min-block-size: 1.65rem; }
		.author .row:has(> .type-switch) { align-items: center; }
		.author .row .field { font-size: .875rem; }
		.author .field { max-inline-size: 100%; padding-inline: .4rem; }
		.author label { min-inline-size: 0; }
		.author .toggle { display: flex; align-items: center; gap: .25rem; min-block-size: 1.65rem; }
		input { accent-color: var(--math-primary); }
		.author input[type=number] { inline-size: 5rem; }
		.author input[type=text] { inline-size: 12rem; }
		.author .wide { flex: 1 1 13rem; }
		.author .wide input { inline-size: 100%; }
		.summary { gap: .5rem 1rem; }
		.summary:empty { display: none; }
		.summary > .entry { justify-content: flex-start; flex: 1 1 15rem; }
		.response { display: inline-flex; gap: .25rem; align-items: center; }
		.response input { inline-size: 6rem; padding-inline: .4rem; text-align: center; }
		.response:has(.correct) { color: var(--math-success); }
		.response:has(.wrong) { color: var(--math-danger); }
		.key { color: var(--math-success); font-weight: 600; }
		.button[aria-pressed=true] {
			background: var(--math-primary-soft);
			border: 1px dashed var(--math-primary);
			color: var(--math-primary);
			font-weight: 600;
		}
		.scroll {
			overflow: auto;
			max-inline-size: 100%;
			max-block-size: 26rem;
			padding: .25rem;
			min-inline-size: 0;
		}
		table { overflow-wrap: normal; border-spacing: 0; inline-size: 100%; text-align: center; }
		thead { position: sticky; inset-block-start: 0; z-index: 1; }
		th, td { padding: .35rem; border-block-end: 1px solid var(--quiz-card-border); }
		th { overflow-wrap: normal; font-size: .875em; background: var(--math-surface); }
		tbody th { position: sticky; inset-inline-start: 0; }
		.bars { display: grid; grid-template-columns: max-content minmax(4rem, 1fr) max-content; gap: .3rem .6rem; align-items: center; }
		.track { background: var(--math-primary-soft); border-radius: .2rem; height: 1rem; }
		.bar { display: block; height: 100%; background: var(--math-primary); border-radius: inherit; }
		input[type=range] { inline-size: 100%; margin: 0; min-inline-size: 0; min-block-size: 2rem; }
		@media (pointer: coarse) {
			.answer .button, .answer .field, .author .toggle { min-block-size: 2.75rem; }
		}
		@media print {
			.scroll { overflow: visible; max-block-size: none; }
			.controls, input[type=range] { display: none; }
		}
	`];

	/** A figure is excluded from quiz scoring. */
	@property({ reflect: true, useDefault: true }) accessor mode: "task" | "display" = "task";
	@property({ attribute: "grading-method", reflect: true, useDefault: true })
	accessor gradingMethod: "partial" | "pass-fail" | "self-assess" | "ungraded" = "partial";
	/** Absolute error allowed for rounded answers. */
	@property({ type: Number, reflect: true, useDefault: true }) accessor tolerance = .0005;
	/** Seed for generated data. Experiments use a fresh seed for each run when zero. */
	@property({ type: Number, reflect: true, useDefault: true }) accessor seed = 0;
	/** Space-separated keys of values to fill in. */
	@property({ reflect: true, useDefault: true }) accessor missing = "";

	@state() protected accessor typed: Record<string, string> = {};
	@state() protected accessor checked = false;

	protected get isTask() { return this.mode !== "display"; }

	override get options() {
		return this.visibleOptions({
			...super.options,
			mode: { type: "select", label: this.msg("Activity"), options: [
				{ value: "task", label: this.msg("Task") }, { value: "display", label: this.msg("Figure (no task)") },
			] },
			gradingMethod: { type: "select", label: this.msg("Grading Method"),
				options: [partialOption(this.msg), passFailOption(this.msg), selfAssessmentOption(this.msg), ungradedOption(this.msg)] },
			tolerance: { type: "number", min: 0, label: this.msg("Tolerance") },
			seed: { type: "number", label: this.msg("Seed") },
		}, this.isTask ? [] : ["points", "hideScoring", "rubric", "gradingMethod", "label", "tolerance"]);
	}

	protected abstract get settings(): string[];
	protected abstract get solutions(): Answers;

	protected willUpdate(changed: PropertyValues) {
		super.willUpdate(changed);
		if (!this.hasUpdated || ["mode", "seed", "missing", "tolerance", ...this.settings].some(key => changed.has(key))) {
			this.reset();
			this.resetFeedback();
		}
	}

	protected updated(changed: PropertyValues) {
		super.updated(changed);
		if (changed.has("mode")) this.refreshDrawer();
	}

	reset() {
		this.typed = {};
		this.checked = false;
	}

	checkValidity() {
		return [...this.solutions.keys()].every(id => Boolean(this.typed[id]?.trim()));
	}

	private correct(id: string, value: number | number[]) {
		const text = this.typed[id] ?? "";
		const tolerance = Number.isFinite(this.tolerance) ? Math.max(0, this.tolerance) : 0;
		if (!Array.isArray(value)) return acceptsNumber(text, value, tolerance);
		const numbers = text.trim().split(/[;\s]+/).map(parseNumber);
		if (!numbers.every((n): n is number => n !== undefined)) return false;
		numbers.sort((a, b) => a - b);
		return numbers.length === value.length && numbers.every((n, i) => acceptsNumber(String(n), value[i], tolerance));
	}

	protected get extraShares(): number[] { return []; }

	checkAnswer(detailedFeedback: boolean) {
		this.checked = detailedFeedback;
		const shares = [...this.extraShares, ...Array.from(this.solutions, ([id, value]) => Number(this.correct(id, value)))];
		if (!shares.length) return 0;
		if (this.gradingMethod === "pass-fail") return Number(shares.every(s => s === 1));
		return shares.reduce((a, b) => a + b, 0) / shares.length;
	}

	protected format(value: number | number[]) {
		return Array.isArray(value) ? value.map(n => formatNumber(n, this.locale)).join("; ") : formatNumber(value, this.locale);
	}

	protected setAnswer(id: string, text: string) {
		if (this.locked || !this.isTask) return;
		this.typed = { ...this.typed, [id]: text };
		this.showRequiredWarning(false);
	}

	protected field(id: string, label: string, value: number | number[]) {
		if (!this.isTask) return this.format(value);
		if (this.editing) return html`<span class="key">${this.format(value)}</span>`;
		const correct = this.checked && this.correct(id, value);
		return html`<span class="response">
			<input id=${id} name=${id} type="text" autocomplete="off" required aria-label=${label}
				class=${`field ${this.checked ? correct ? "correct" : "wrong" : ""}`}
				aria-invalid=${this.checked && !correct ? "true" : nothing} ?disabled=${this.locked}
				.value=${live(this.typed[id] ?? "")} @input=${(e: Event) => this.setAnswer(id, (e.target as HTMLInputElement).value)} />
			${this.checked ? correct ? "✓" : "✗" : nothing}
		</span>`;
	}

	protected cell(id: string, label: string, value: number, hidden: boolean) {
		if (!this.isTask) return this.format(value);
		if (this.editing) return html`<button type="button" class="button small" aria-label=${`${label} ${this.format(value)}`}
			aria-pressed=${String(hidden)} @click=${() => this.toggleMissing(id)}>${this.format(value)}</button>`;
		return hidden ? this.field(id, label, value) : this.format(value);
	}

	protected bar(id: string, label: string, value: number, max: number, step: number, hidden: boolean) {
		if (this.isTask && !this.editing && hidden) {
			const answer = this.typed[id]?.trim() ?? "";
			const n = answer.endsWith("%") ? (parseNumber(answer.slice(0, -1)) ?? 0) / 100 : parseNumber(answer) ?? 0;
			return html`<input type="range" min="0" max=${max} step=${step} aria-label=${label}
				?disabled=${this.locked} .value=${live(String(n))} @input=${(e: Event) => this.setAnswer(id, (e.target as HTMLInputElement).value)} />`;
		}
		return html`<span class="track"><span class="bar" style=${`width:${100 * value / max}%`}></span></span>`;
	}

	protected toggleMissing(id: string) {
		const set = words(this.missing);
		if (set.has(id)) set.delete(id);
		else set.add(id);
		this.configure({ missing: [...set].join(" ") });
	}

	protected configure(attributes: Record<string, string | number | null>) {
		if (!this.editing || !this.isConnected) return;
		transaction(this, () => {
			for (const [key, value] of Object.entries(attributes)) {
				if (value === null) this.removeAttribute(key);
				else this.setAttribute(key, String(value));
			}
		});
	}

	protected presets(choices: Record<string, Record<string, string | number | null>>) {
		return html`<select class="type-switch" aria-label=${this.msg("Examples")} @change=${(e: Event) => {
			const menu = e.target as HTMLSelectElement;
			const attributes = choices[menu.value];
			if (attributes) this.configure(attributes);
			menu.selectedIndex = 0;
		}}>
			<option disabled selected>${this.msg("Examples")}</option>
			${Object.keys(choices).map(name => html`<option value=${name}>${name}</option>`)}
		</select>`;
	}

	protected select(name: string, label: string, value: string, choices: Choices, onChange = (next: string) => this.configure({ [name]: next })) {
		return html`<label for=${name}>${label}
			<select class="field" id=${name} @change=${(e: Event) => onChange((e.target as HTMLSelectElement).value)}>
				${Object.entries(choices).map(([key, text]) => html`<option value=${key} .selected=${key === value}>${text}</option>`)}
			</select></label>`;
	}

	protected setting(name: string, label: string, value: string | number, min?: number, max?: number) {
		return html`<label for=${name} class=${typeof value === "string" ? "wide" : ""}>${label}
			<input class="field" id=${name} type=${typeof value === "number" ? "number" : "text"}
				min=${min ?? nothing} max=${max ?? nothing} step=${min == null ? "any" : 1} .value=${live(String(value))}
				@change=${(e: Event) => {
					const input = e.target as HTMLInputElement;
					if (input.reportValidity() && (input.type !== "number" || input.value)) this.configure({ [name]: input.value });
					else input.value = String(value);
				}} /></label>`;
	}

	protected checkbox(name: string, label: string, active: boolean, change: () => void) {
		return html`<label for=${name} class="toggle"><input id=${name} type="checkbox" .checked=${active} @change=${change} />${label}</label>`;
	}
}
