import { computed, signal } from "@webwriter/lit";
import { registerQuizType } from "@webwriter/tasks/api";
import { css, html, nothing, type PropertyValues, type TemplateResult } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { name as packageId } from "../../package.json";
import { messageFor } from "../components/localization";
import { StochasticTask, words, type Answers, type Choices } from "../components/stochastic-task";
import ExperimentIcon from "../icons/random-experiment.svg";
import { newSeed, Random } from "../model/random";
import { distribution, numberList, outcomes, sampleOutcome, type Outcome, type Statistic } from "../model/stochastics";

declare global {
	interface HTMLElementTagNameMap {
		"webwriter-random-experiment": WebwriterRandomExperiment;
	}
}

registerQuizType({
	packageId, widgetPosition: 80, section: "write", id: "webwriter-random-experiment",
	getName: (locale, translate = messageFor(locale)) => translate("Random experiment"),
	icon: ExperimentIcon,
	createInstance: () => document.createElement("webwriter-random-experiment"),
	matches: element => element.localName === "webwriter-random-experiment" && element.getAttribute("mode") !== "display",
});

const comparisons = { eq: "=", ne: "≠", lt: "<", le: "≤", gt: ">", ge: "≥" };
const colors = ["#c03a50", "#1266b3", "#008268", "#9752b3", "#aa5707", "#52657d"];
const pathId = (path: number[]) => path.map(i => i + 1).join("-");
const pips = ["", "4", "08", "048", "0268", "02468", "023568"];

/** Draw from a finite sample space. Branches, event probability and simulated results use the same weights. */
@customElement("webwriter-random-experiment")
export class WebwriterRandomExperiment extends StochasticTask {
	static styles = [StochasticTask.styles, css`
		.objects, .legend, .event, .outcomes { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: .6rem; }
		.objects { padding-block: .6rem; }
		.legend, .event { font-size: .875rem; gap: .35rem .75rem; }
		.event { color: var(--math-primary); font-weight: 600; }
		.token {
			display: inline-grid; place-items: center; width: 3.2rem; height: 3.2rem;
			background: var(--math-primary-soft); color: var(--math-primary); border: 2px solid currentColor;
			border-radius: .6rem; font-size: 1.15rem; font-weight: 600; box-shadow: 0 2px 0 currentColor;
		}
		.die { grid-template: repeat(3, 1fr) / repeat(3, 1fr); padding: .35rem; }
		.die i { background: currentColor; border-radius: 50%; width: .56rem; height: .56rem; }
		.coins { border-radius: 50%; color: var(--math-warning); background: var(--math-warning-soft); border: 4px double; }
		.cards { border-radius: .3rem; height: 4.3rem; }
		.urn, .swatch { color: white; border-radius: 50%; border: 0; box-shadow: none; }
		.swatch { display: inline-grid; width: 1.55rem; height: 1.55rem; place-items: center; }
		.spinner-wheel { width: 5rem; height: 5rem; border-radius: 50%; outline: 2px solid var(--math-surface); }
		.outcomes { gap: .25rem; }
		.pairs { display: grid; width: max-content; margin-inline: auto; gap: .2rem; justify-items: stretch; text-align: center; align-items: center; }
		.pairs .button, .pairs span { padding: .25rem; font-size: .8125rem; min-inline-size: 2rem; }
		.pick[aria-pressed=true] { color: var(--math-surface); background: var(--math-primary); border-style: solid; }
		.pick:disabled { opacity: 1; cursor: default; }
		.pick.wrong { outline: 2px solid var(--math-danger); outline-offset: -2px; }
		.tree, .tree ul { padding: 0; margin: 0; list-style: none; }
		.tree { width: max-content; margin-inline: auto; }
		.tree li { display: flex; align-items: center; position: relative; padding-inline-start: 1.15rem; }
		.tree li::before, .tree li::after {
			content: ""; position: absolute; inset-inline-start: 0; height: 50%; width: .95rem;
			border-inline-start: 1px solid var(--math-input-border);
		}
		.tree li::before { top: 0; border-block-end: 1px solid var(--math-input-border); }
		.tree li::after { bottom: 0; }
		.tree li:first-child::before, .tree li:last-child::after { border-inline-start: none; }
		.branch { display: flex; align-items: center; gap: .4rem; margin: .2rem .4rem .2rem 0; min-height: 2rem; }
		.branch strong { color: var(--math-primary); }
		.tally { text-align: center; }
		@container (width < 24rem) { .pairs .button, .pairs span { min-inline-size: 1.65rem; font-size: .75rem; } }
	`];

	@property({ reflect: true, useDefault: true }) accessor experiment: "dice" | "coins" | "urn" | "spinner" | "cards" | "custom" = "dice";
	@property({ reflect: true, useDefault: true }) accessor view: "objects" | "grid" | "tree" | "chart" = "objects";
	@property({ type: Number, reflect: true, useDefault: true }) accessor draws = 2;
	@property({ type: Number, reflect: true, useDefault: true }) accessor faces = 6;
	/** Positive integer counts for pools or relative weights for coins and spinners. */
	@property({ reflect: true, useDefault: true }) accessor weights = "";
	/** Semicolon-separated names, in face order. */
	@property({ reflect: true, useDefault: true }) accessor labels = "";
	@property({ type: Boolean, attribute: "without-replacement", reflect: true, useDefault: true }) accessor withoutReplacement = false;
	@property({ reflect: true, useDefault: true }) accessor statistic: Statistic = "sum";
	/** Face to count, numbered from one. */
	@property({ type: Number, reflect: true, useDefault: true }) accessor face = 1;
	@property({ reflect: true, useDefault: true }) accessor comparison: keyof typeof comparisons | "manual" = "eq";
	@property({ type: Number, reflect: true, useDefault: true }) accessor target = 7;
	/** Ordered outcomes in a manually chosen event, e.g. "1-2 2-1". */
	@property({ reflect: true, useDefault: true }) accessor event = "";
	/** Space-separated tasks: mark, probability, frequency, count and expected. */
	@property({ reflect: true, useDefault: true }) accessor answers = "probability";
	@property({ reflect: true, useDefault: true }) accessor simulation: "off" | "single" | "batch" = "batch";
	/** Number of trials until the run stops. */
	@property({ type: Number, reflect: true, useDefault: true }) accessor trials = 100;
	/** Optional payoffs for event and complement, separated by a space. */
	@property({ reflect: true, useDefault: true }) accessor payoffs = "";

	private history = signal<number[]>([]);
	private readonly experimentSignals = {
		...super.signals,
		/** Values recorded since the last reset. */
		results: {
			signal: computed(() => this.history.get()), shape: "series",
			label: { _: "Experiment results", de: "Versuchsergebnisse" },
			description: { _: "One value per trial since the last reset.", de: "Ein Wert je Versuch seit dem letzten Zurücksetzen." },
		},
	};

	override get signals() { return this.experimentSignals; }

	@state() private accessor samples: Outcome[] = [];
	@state() private accessor marked = new Set<string>();
	@state() private accessor emptyEvent = false;
	private random: Random;
	private space: Outcome[] = [];
	private favorable = new Set<string>();
	private branches = new Map<string, number>();
	private probabilities: [number, number][] = [];

	protected get settings() {
		return ["experiment", "draws", "faces", "weights", "labels", "withoutReplacement", "statistic", "face",
			"comparison", "target", "event", "answers", "simulation", "trials", "view", "payoffs"];
	}

	override get options() {
		return { ...super.options, seed: { type: "number" as const, label: this.msg("Seed (0 for a fresh run)") } };
	}

	private get counts() {
		if (this.experiment === "dice") return Number.isInteger(this.faces) && this.faces >= 2 && this.faces <= 32 ? Array(this.faces).fill(1) as number[] : [];
		const defaults = { coins: "1 1", urn: "3 2", spinner: "2 1 1", cards: "1 1 1 1", custom: "1 1 1" };
		const counts = numberList(this.weights || defaults[this.experiment] || "");
		return this.experiment === "coins" && counts.length !== 2 ? [] : counts;
	}

	private get names() {
		const labels = this.labels.split(";").map(s => s.trim());
		const defaults = this.experiment === "coins" ? [this.msg("Heads"), this.msg("Tails")]
			: this.experiment === "urn" ? [this.msg("Red"), this.msg("Blue"), this.msg("Green")] : [];
		return this.counts.map((_, i) => labels[i] || defaults[i] || String(i + 1));
	}

	private get requested() { return words(this.answers); }
	private get limit() { return Math.min(10000, Math.max(1, Math.round(this.trials) || 100)); }
	private get simulate() { return this.simulation !== "off" || this.requested.has("frequency"); }
	private get independent() { return !this.withoutReplacement || ["dice", "coins", "spinner"].includes(this.experiment); }
	private get probability() {
		return this.space.reduce((sum, o) => sum + (this.favorable.has(pathId(o.path)) ? o.probability : 0), 0);
	}

	private inEvent(outcome: Outcome, manual: Set<string>) {
		const n = outcome.value;
		switch (this.comparison) {
			case "manual": return manual.has(pathId(outcome.path));
			case "ne": return n !== this.target;
			case "lt": return n < this.target;
			case "le": return n <= this.target;
			case "gt": return n > this.target;
			case "ge": return n >= this.target;
			default: return n === this.target;
		}
	}

	protected willUpdate(changed: PropertyValues) {
		super.willUpdate(changed);
		if (this.hasUpdated && !this.settings.some(key => changed.has(key))) return;
		const validFace = this.statistic !== "occurrences" || Number.isInteger(this.face) && this.face > 0 && this.face <= this.counts.length;
		const validPayoffs = !this.requested.has("expected") || !this.payoffs.trim() || numberList(this.payoffs).length === 2;
		this.space = validFace && validPayoffs ? outcomes(this.counts, this.draws, this.independent, this.statistic, this.face - 1) : [];
		this.probabilities = distribution(this.space);
		const manual = words(this.event);
		this.favorable = new Set(this.space.filter(o => this.inEvent(o, manual)).map(o => pathId(o.path)));
		this.branches.clear();
		for (const { path, branches } of this.space) {
			branches.forEach((value, i) => this.branches.set(pathId(path.slice(0, i + 1)), value));
		}
	}

	private get hits() { return this.samples.filter(o => this.favorable.has(pathId(o.path))).length; }

	private get expected() {
		const [win, lose] = numberList(this.payoffs);
		return lose !== undefined ? win * this.probability + lose * (1 - this.probability)
			: this.space.reduce((sum, o) => sum + o.value * o.probability, 0);
	}

	protected get solutions() {
		const result: Answers = new Map();
		const requested = this.requested;
		if (requested.has("probability")) result.set("probability", this.probability);
		if (requested.has("count")) result.set("count", this.space.length);
		if (requested.has("expected")) result.set("expected", this.expected);
		if (requested.has("frequency")) result.set("frequency", this.samples.length ? this.hits / this.samples.length : 0);
		const missing = words(this.missing);
		if (this.view === "tree") {
			for (const [id, value] of this.branches) if (missing.has("branch-" + id)) result.set("branch-" + id, value);
		} else if (this.view === "chart") {
			for (const [n, value] of this.probabilities) if (missing.has("p-" + n)) result.set("p-" + n, value);
		}
		return result;
	}

	protected get extraShares() {
		if (!this.requested.has("mark")) return [];
		if (!this.favorable.size) return [Number(this.emptyEvent)];
		const hits = [...this.marked].filter(id => this.favorable.has(id)).length;
		return [Math.max(0, 2 * hits - this.marked.size) / this.favorable.size];
	}

	private get runOnly() { return !this.solutions.size && !this.requested.has("mark"); }

	checkValidity() {
		if (!this.space.length) return false;
		if (this.runOnly) return this.simulate && this.samples.length === this.limit;
		return (!this.requested.has("frequency") || this.samples.length === this.limit)
			&& (!this.requested.has("mark") || this.marked.size > 0 || this.emptyEvent) && super.checkValidity();
	}

	protected get requiredWarningMessage() {
		return (this.runOnly || this.requested.has("frequency")) && this.samples.length < this.limit
			? this.msg("Finish the trials first.") : this.msg("Complete all answers first.");
	}

	checkAnswer(detailedFeedback: boolean) {
		return this.runOnly ? Number(this.checkValidity()) : super.checkAnswer(detailedFeedback);
	}

	reset() {
		super.reset();
		this.marked = new Set();
		this.emptyEvent = false;
		this.clearTrials();
	}

	private clearTrials() {
		this.samples = [];
		this.random = new Random(this.seed || newSeed());
		this.history.set([]);
		const { frequency, ...rest } = this.typed;
		this.typed = rest;
	}

	private run(count: number) {
		if (this.locked || !this.space.length || !this.simulate) return;
		const samples = [...this.samples];
		for (let i = 0; i < count && samples.length < this.limit; i++) samples.push(sampleOutcome(this.space, this.random));
		this.samples = samples;
		this.history.set(samples.map(o => o.value));
		this.showRequiredWarning(false);
	}

	private get experiments(): Choices {
		return { dice: this.msg("Dice"), coins: this.msg("Coins"), urn: this.msg("Urn"), spinner: this.msg("Spinner"),
			cards: this.msg("Cards"), custom: this.msg("Custom") };
	}

	private get statistics(): Choices {
		return { sum: this.msg("Sum"), product: this.msg("Product"), occurrences: this.msg("Occurrences") };
	}

	private get answerLabels(): Choices {
		return { mark: this.msg("Mark outcomes"), probability: this.msg("Probability"), frequency: this.msg("Relative frequency"),
			count: this.msg("Number of ordered outcomes"), expected: this.msg("Expected value") };
	}

	private author() {
		const base = { weights: null, labels: null, "without-replacement": null, face: 1, faces: 6, comparison: "eq", payoffs: null,
			missing: null, simulation: "off", draws: 2, statistic: "sum", target: 7, experiment: "dice", trials: 100 };
		const views = { objects: this.msg("Objects"), grid: this.msg("Outcome grid"), tree: this.msg("Probability tree"), chart: this.msg("Distribution") };
		const requested = this.requested;
		return html`<div class="author">
			<div class="row"><span class="author-title">${this.msg("Random experiment")}</span>
			${this.presets({
				[this.msg("Two dice")]: { ...base, view: "grid", answers: "mark probability" },
				[this.msg("Coin toss")]: { ...base, experiment: "coins", draws: 1, statistic: "occurrences",
					target: 1, simulation: "batch", view: "objects", answers: "probability frequency" },
				[this.msg("Draw without replacement")]: { ...base, experiment: "urn", "without-replacement": "",
					statistic: "occurrences", target: 2, view: "tree", missing: "branch-1-2 branch-2-2", answers: "probability" },
				[this.msg("Distribution of sums")]: { ...base, view: "chart", missing: "p-5 p-7 p-9", answers: "expected" },
			})}</div>
			<div class="row">
				${this.select("experiment", this.msg("Experiment"), this.experiment, this.experiments, experiment =>
					this.configure({ experiment, labels: null, weights: null, face: 1, missing: null, event: null,
						statistic: experiment === "dice" ? "sum" : "occurrences",
						"without-replacement": experiment === "cards" ? "" : null,
						comparison: "eq", target: experiment === "dice" ? 7 : 1 }))}
				${this.setting("draws", this.msg("Draws per trial"), this.draws, 1, 8)}
				${this.experiment === "dice" ? this.setting("faces", this.msg("Faces"), this.faces, 2, 32) : nothing}
				${this.select("view", this.msg("Representation"), this.view, views)}
			</div>
			${this.experiment === "dice" ? nothing : html`<div class="row">
				${this.setting("weights", this.msg("Counts or weights"), this.weights || this.counts.join(" "))}
				${this.setting("labels", this.msg("Labels separated by semicolons"), this.labels)}
				${["urn", "cards", "custom"].includes(this.experiment)
					? this.checkbox("without-replacement", this.msg("Without replacement"), this.withoutReplacement,
						() => this.configure({ "without-replacement": this.withoutReplacement ? null : "" })) : nothing}
			</div>`}
			<details><summary>${this.msg("Event and answers")}</summary>
				<div class="row">
					${this.select("statistic", this.msg("Value"), this.statistic, this.statistics)}
					${this.statistic === "occurrences" ? this.select("face", this.msg("Outcome"), String(this.face),
						Object.fromEntries(this.names.map((name, i) => [i + 1, name]))) : nothing}
					${this.select("comparison", this.msg("Event"), this.comparison, { ...comparisons, manual: this.msg("Select outcomes") })}
					${this.comparison === "manual" ? nothing : this.setting("target", this.msg("Target"), this.target)}
				</div>
				${this.isTask ? html`<div class="row">
					${Object.entries(this.answerLabels).map(([id, label]) => this.checkbox("ask-" + id, label, requested.has(id), () => {
						if (requested.has(id)) requested.delete(id);
						else requested.add(id);
						this.configure({ answers: [...requested].join(" "), ...(requested.has("frequency") && this.simulation === "off" ? { simulation: "batch" } : {}) });
					}))}
				</div>` : nothing}
				${requested.has("expected") ? this.setting("payoffs", this.msg("Optional payoffs for a hit and a miss"), this.payoffs) : nothing}
				${this.isTask ? html`<div class="row">
					${this.select("simulation", this.msg("Simulation"), this.simulation, {
						...(!requested.has("frequency") ? { off: this.msg("Off") } : {}),
						single: this.msg("One trial at a time"), batch: this.msg("Multiple trials"),
					})}
					${this.simulate ? this.setting("trials", this.msg("Trials"), this.trials, 1, 10000) : nothing}
				</div>` : nothing}
			</details>
			${this.isTask && (this.view === "tree" || this.view === "chart")
				? html`<span class="helper">${this.msg("Click probabilities to turn them into blanks.")}</span>` : nothing}
			${this.isTask && this.runOnly ? html`<span class="helper">${this.simulate ? this.msg("Completing all trials earns full credit.") : this.msg("Choose at least one answer.")}</span>` : nothing}
		</div>`;
	}

	private token(i: number) {
		const name = this.names[i];
		const n = i + 1;
		if (this.experiment === "dice" && n <= 6) {
			return html`<span role="img" aria-label=${name} class="token die">
				${[...pips[n]].map(pos => html`<i style=${`grid-area:${1 + Math.floor(Number(pos) / 3)} / ${Number(pos) % 3 + 1}`}></i>`)}
			</span>`;
		}
		return html`<span class=${`token ${this.experiment}`} role="img" aria-label=${name}
			style=${this.experiment === "urn" ? `background:${colors[i % colors.length]}` : nothing}>
			${this.experiment === "coins" ? name.slice(0, 1) : n}</span>`;
	}

	private objects() {
		const counts = this.counts;
		const names = this.names;
		const total = counts.reduce((a, b) => a + b, 0);
		const last = this.samples.at(-1);
		let start = 0;
		const segments = counts.map((n, i) => {
			const end = start + n * 100 / total;
			const segment = `${colors[i % colors.length]} ${start}% ${end}%`;
			start = end;
			return segment;
		});
		const paths = last?.path ?? (this.experiment === "urn" && total <= 20
			? counts.flatMap((n, i) => Array(n).fill(i) as number[]) : Array.from({ length: this.draws }, (_, i) => i % counts.length));
		return html`<div class="objects">
			${this.experiment === "spinner" ? html`<span class="spinner-wheel" aria-hidden="true"
				style=${`background:conic-gradient(${segments.join(",")})`}></span>` : nothing}
			${this.experiment !== "spinner" || last ? paths.map(i => this.token(i)) : nothing}
		</div>
		<div class="legend">
			<span>${this.experiments[this.experiment]} · ${this.msg("Draws per trial")} ${this.draws}${this.experiment === "dice" ? ` · ${this.msg("Faces")} ${this.faces}` : ""}</span>
			${this.experiment !== "dice" ? counts.map((n, i) => html`<span>
				<span class="swatch" style=${`background:${colors[i % colors.length]}`}>${i + 1}</span> ${names[i]} × ${n}
			</span>`) : nothing}
			${["urn", "cards", "custom"].includes(this.experiment)
				? this.independent ? this.msg("With replacement") : this.msg("Without replacement") : nothing}
		</div>`;
	}

	private pick(o: Outcome) {
		const id = pathId(o.path);
		const manual = this.editing && this.comparison === "manual";
		const interactive = this.isTask && this.requested.has("mark");
		const right = this.favorable.has(id);
		const pressed = this.editing || !this.isTask || !interactive ? right : this.marked.has(id);
		const wrong = interactive && this.checked && right !== pressed;
		const label = o.path.map(i => i + 1).join(", ");
		const text = this.draws === 2 && !interactive && this.comparison !== "manual" ? String(o.value) : label;
		if (!this.editing && !this.isTask) return html`<span class=${right ? "key" : ""}>${text}${right ? " ✓" : ""}</span>`;
		if (!manual && !interactive && !this.editing && this.isTask && this.comparison !== "manual") return html`<span>${text}</span>`;
		return html`<button type="button" class=${`button pick ${wrong ? "wrong" : ""}`}
			aria-label=${label + (wrong ? " ✗" : "")} aria-pressed=${String(pressed)}
			?disabled=${!manual && (!interactive || this.locked)} @click=${() => {
				if (manual) {
					const event = words(this.event);
					if (event.has(id)) event.delete(id);
					else event.add(id);
					this.configure({ event: [...event].join(" ") });
				} else if (!this.locked && interactive) {
					const marked = new Set(this.marked);
					if (marked.has(id)) marked.delete(id);
					else marked.add(id);
					this.emptyEvent = false;
					this.marked = marked;
					this.showRequiredWarning(false);
				}
			}}>${text}${wrong ? " ✗" : ""}</button>`;
	}

	private grid() {
		const names = this.names;
		const pairs = new Map(this.space.map(o => [pathId(o.path), o]));
		return html`<div class="scroll" tabindex="0" role="region" aria-label=${this.msg("Outcome grid")}>
			${this.draws === 2 ? html`<div class="pairs" style=${`grid-template-columns: repeat(${names.length + 1}, auto)`}>
				<span>↘</span>${names.map((_, i) => html`<strong>${i + 1}</strong>`)}
				${names.map((_, i) => html`<strong>${i + 1}</strong>${names.map((_, j) => {
					const o = pairs.get(pathId([i, j]));
					return o ? this.pick(o) : html`<span>–</span>`;
				})}`)}
			</div>` : html`<div class="outcomes">${this.space.map(o => this.pick(o))}</div>`}
		</div>
		${this.isTask && !this.editing && this.requested.has("mark") ? html`<div class="controls">
			<button class="button small" type="button" aria-pressed=${String(this.emptyEvent)} ?disabled=${this.locked}
				@click=${() => { this.emptyEvent = !this.emptyEvent; this.marked = new Set(); this.showRequiredWarning(false); }}>
				${this.msg("No matching outcomes")}</button></div>` : nothing}`;
	}

	private tree() {
		const names = this.names;
		const missing = words(this.missing);
		const level = (path: number[]): TemplateResult => html`<ul>${names.map((name, i) => {
			const next = [...path, i];
			const id = pathId(next);
			const value = this.branches.get(id);
			if (value === undefined) return nothing;
			return html`<li><span class="branch">
				${this.cell("branch-" + id, `${this.msg("Probability")} · ${next.map(j => names[j]).join(" → ")}`,
					value, missing.has("branch-" + id))}
				<strong>${name}</strong></span>${next.length < this.draws ? level(next) : nothing}</li>`;
		})}</ul>`;
		return html`<div class="scroll" tabindex="0" role="region" aria-label=${this.msg("Probability tree")}>
			<div class="tree">${level([])}</div>
		</div>`;
	}

	private chart() {
		const missing = words(this.missing);
		return html`<div class="scroll" tabindex="0" role="region" aria-label=${this.msg("Distribution")}>
			<div class="bars">${this.probabilities.map(([n, p]) => {
				const id = "p-" + n;
				const label = `${this.msg("Probability")} · ${n}`;
				return html`<span>${n}</span>${this.bar(id, label, p, 1, .001, missing.has(id))}
					${this.cell(id, label, p, missing.has(id))}`;
			})}</div>
		</div>`;
	}

	private controls() {
		const remaining = this.limit - this.samples.length;
		const last = this.samples.at(-1);
		const counts = new Map<number, number>();
		for (const { value } of this.samples) counts.set(value, (counts.get(value) ?? 0) + 1);
		return html`<div class="controls">
			${(this.simulation === "single" ? [1] : [1, 10, 100].filter(n => n <= this.limit)).map(n =>
				html`<button type="button" class="button run" ?disabled=${this.locked || remaining < n}
					@click=${() => this.run(n)}>${this.experiment === "dice" ? this.msg("Roll") : this.experiment === "coins" ? this.msg("Toss") : this.experiment === "spinner" ? this.msg("Spin") : this.msg("Draw")} × ${n}</button>`)}
			<button type="button" class="button text" ?disabled=${this.locked || !last}
				@click=${() => this.clearTrials()}>${this.msg("Reset")}</button>
		</div>
		<div class="helper tally" role="status">${this.msg("Trials")} ${this.samples.length}/${this.limit}
			· ${this.msg("Hits")} ${this.hits}
			${last ? ` · ${this.msg("Last result")} ${last.path.map(i => this.names[i]).join(", ")}` : nothing}</div>
		${last ? html`<div class="bars">${this.probabilities.map(([n]) => {
			const count = counts.get(n) ?? 0;
			return html`<span>${n}</span>${this.bar("", "", count, this.samples.length, 1, false)}<span>${count}</span>`;
		})}</div>` : nothing}`;
	}

	protected renderAnswer() {
		const stat = this.statistic === "occurrences" ? `${this.statistics.occurrences} (${this.names[this.face - 1]})` : this.statistics[this.statistic];
		const labels = this.answerLabels;
		const asked = this.requested;
		const solutions = this.solutions;
		const useGrid = this.view === "grid" || (this.isTask && asked.has("mark")) || this.comparison === "manual";
		return html`${this.editing ? this.author() : nothing}
			${!this.space.length ? html`<span role="status">${this.msg("Check the weights, draws and payoffs. Use up to 400 ordered outcomes.")}</span>`
			: html`${this.objects()}
				<div class="event">${this.comparison === "manual" ? this.msg("Selected event") : `${stat} ${comparisons[this.comparison]} ${this.format(this.target)}`}
					${asked.has("expected") && this.payoffs ? ` · ${this.msg("Payoffs (hit, miss)")} ${this.payoffs}` : nothing}</div>
				${asked.has("mark") && this.isTask ? html`<span class="helper tally">${this.msg("Mark all matching outcomes.")}</span>` : nothing}
				${useGrid ? this.grid() : nothing}
				${this.view === "tree" ? this.tree() : this.view === "chart" ? this.chart() : nothing}
				${this.simulate && this.isTask ? this.controls() : nothing}
				<div class="summary">${Object.entries(labels).map(([id, label]) => {
					const value = solutions.get(id);
					if (value === undefined || !this.isTask && id === "frequency") return nothing;
					return html`<span class="entry">${label}
						${id === "frequency" && this.samples.length < this.limit
							? html`<span class="helper">${this.msg("Finish the trials first.")}</span>` : this.field(id, label, value)}</span>`;
				})}</div>`}`;
	}
}
