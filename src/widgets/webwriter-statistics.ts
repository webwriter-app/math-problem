import { isSeries, type EffectDeclaration } from "@webwriter/lit";
import { watchSignal } from "@webwriter/widget/signals";
import { registerQuizType } from "@webwriter/tasks/api";
import { css, html, nothing, type PropertyValues } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { name as packageId } from "../../package.json";
import { messageFor } from "../components/localization";
import { StochasticTask, words, type Answers, type Choices } from "../components/stochastic-task";
import StatisticsIcon from "../icons/statistics.svg";
import { parseNumber } from "../model/numbers";
import { Random } from "../model/random";
import { describe, frequencies, histogram, numberList } from "../model/stochastics";

declare global {
	interface HTMLElementTagNameMap {
		"webwriter-statistics": WebwriterStatistics;
	}
}

registerQuizType({
	packageId, widgetPosition: 90, section: "write", id: "webwriter-statistics",
	getName: (locale, translate = messageFor(locale)) => translate("Statistics"),
	icon: StatisticsIcon,
	createInstance: () => document.createElement("webwriter-statistics"),
	matches: element => element.localName === "webwriter-statistics" && element.getAttribute("mode") !== "display",
});

const boxKeys = ["min", "q1", "median", "q3", "max"] as const;
type Measure = keyof ReturnType<typeof describe>;
type Row = { label: string; id: string; count: number };

/** Read a data set, complete a frequency table or chart and calculate selected descriptive measures. */
@customElement("webwriter-statistics")
export class WebwriterStatistics extends StochasticTask {
	static styles = [StochasticTask.styles, css`
		.data { display: flex; flex-wrap: wrap; gap: .3rem; padding: 0; margin: 0; list-style: none; }
		.data li { background: var(--math-primary-soft); border-radius: var(--math-radius); padding: .3rem .6rem; }
		.data .field { inline-size: 4.5rem; }
		.dots { display: flex; flex-wrap: wrap; gap: .15rem; }
		.dots span { width: .65rem; height: .65rem; border-radius: 50%; background: var(--math-primary); }
		.histogram { row-gap: 0; }
		.histogram .track { height: 100%; padding-block: 1px; }
		.histogram .bar { border-radius: 0; }
		.boxplot { inline-size: 100%; max-block-size: 8rem; color: var(--math-primary); }
		.five { display: flex; flex-wrap: wrap; justify-content: space-around; gap: .3rem; }
		.five .entry { flex-direction: column; font-size: .875rem; gap: .25rem; }
	`];

	/** Manual numbers separated by spaces or semicolons. */
	@property({ reflect: true, useDefault: true }) accessor data = "1 2 4 3 2 5 4 2 3 4 4 2 4 5 4";
	@property({ reflect: true, useDefault: true }) accessor source: "manual" | "generated" = "manual";
	@property({ type: Number, reflect: true, useDefault: true }) accessor count = 20;
	@property({ type: Number, reflect: true, useDefault: true }) accessor min = 1;
	@property({ type: Number, reflect: true, useDefault: true }) accessor max = 6;
	@property({ type: Number, reflect: true, useDefault: true }) accessor bins = 5;
	@property({ reflect: true, useDefault: true }) accessor view: "list" | "table" | "bars" | "histogram" | "dots" | "box" = "table";
	/** Measures to calculate, separated by spaces. */
	@property({ reflect: true, useDefault: true }) accessor measures = "mean median";
	/** Also show the observations above the diagram. */
	@property({ type: Boolean, attribute: "show-data", reflect: true, useDefault: true }) accessor showData = false;

	@state() private accessor series: number[] | undefined;
	@property({ attribute: "data-from" }) accessor dataFrom: string | null = null;
	readonly effects: Record<string, EffectDeclaration> = {
		"data-from": {
			accepts: ["series"], label: { _: "Experiment results", de: "Versuchsergebnisse" },
			connect: (source, lifetime) => {
				watchSignal(source, value => {
					this.series = isSeries(value) ? [...value] : [];
				}, lifetime);
				lifetime.addEventListener("abort", () => { this.series = undefined; }, { once: true });
			},
		},
	};

	private values: number[] = [];
	private rows: Row[] = [];
	private numberLocale = "";
	private summary = describe([0]);

	protected get settings() { return ["data", "dataFrom", "source", "min", "max", "count", "bins", "view", "measures", "showData"]; }

	private observations() {
		if (this.series) return this.series.length <= 10000 ? this.series : [];
		if (this.dataFrom) return [];
		if (this.source !== "generated") {
			const list = numberList(this.data);
			return list.length <= 10000 ? list : [];
		}
		if (![this.min, this.max, this.count].every(Number.isSafeInteger) || this.min > this.max || this.count < 1 || this.count > 1000) return [];
		const random = new Random(this.seed);
		return Array.from({ length: this.count }, () => random.int(this.min, this.max));
	}

	protected willUpdate(changed: PropertyValues) {
		super.willUpdate(changed);
		// Freeze the data being graded until retry, even if a linked experiment keeps running.
		if (!this.editing && this.locked) return;
		const keys = [...this.settings, "seed", "series", "submitted", "partLocked", "mode"];
		if (this.hasUpdated && !keys.some(key => changed.has(key)) && this.numberLocale === this.locale) return;
		this.numberLocale = this.locale;
		const values = this.observations();
		if (values !== this.values && (values.length !== this.values.length || values.some((n, i) => n !== this.values[i]))) this.reset();
		this.values = values;
		if (!values.length) return;
		this.summary = describe(values);
		this.rows = this.view === "histogram"
			? histogram(values, this.bins).map(({ low, high, count }, i, bins) => ({
				id: `bin-${i}`, label: `[${this.format(low)}; ${this.format(high)}${i === bins.length - 1 ? "]" : ")"}`, count,
			}))
			: frequencies(values).map(([n, count]) => ({ id: `count-${n}`, label: this.format(n), count }));
	}

	private get names(): Record<Measure, string> {
		return {
			mean: this.msg("Mean"), median: this.msg("Median"), modes: this.msg("Mode"), range: this.msg("Range"),
			min: this.msg("Minimum"), q1: this.msg("Lower quartile"), q3: this.msg("Upper quartile"), max: this.msg("Maximum"),
			variance: this.msg("Variance"), deviation: this.msg("Standard deviation"),
		};
	}

	private get requested() {
		const selected = words(this.measures);
		return (Object.keys(this.names) as Measure[]).filter(key => selected.has(key));
	}

	private get needsList() {
		const hidden = words(this.missing);
		return this.isTask && (this.view === "histogram" || this.view === "box"
			|| this.rows.some(row => hidden.has(row.id) && (this.view !== "table" || hidden.has("rel-" + row.id))));
	}

	private get showList() { return this.view === "list" || this.showData || this.needsList; }

	protected get solutions() {
		const result: Answers = new Map();
		if (!this.values.length) return result;
		const missing = words(this.missing);
		if (this.showList) this.values.forEach((value, i) => {
			if (missing.has(`data-${i}`)) result.set(`data-${i}`, value);
		});
		if (this.view !== "list" && this.view !== "box") {
			for (const { id, count } of this.rows) {
				if (missing.has(id)) result.set(id, count);
				if (this.view === "table" && missing.has("rel-" + id)) result.set("rel-" + id, count / this.values.length);
			}
		}
		for (const key of this.requested) result.set(key, this.summary[key]);
		return result;
	}

	checkValidity() {
		return this.values.length > 0 && (this.solutions.size > 0 || this.isUngraded) && super.checkValidity();
	}

	private toggleMeasure(name: string) {
		const set = words(this.measures);
		if (set.has(name)) set.delete(name);
		else set.add(name);
		this.configure({ measures: [...set].join(" ") });
	}

	private author() {
		const views: Choices = {
			list: this.msg("Data list"), table: this.msg("Frequency table"), bars: this.msg("Bar chart"),
			histogram: this.msg("Histogram"), dots: this.msg("Dot plot"), box: this.msg("Box plot"),
		};
		const linked = this.series || this.hasAttribute("data-from");
		return html`<div class="author">
			<div class="row"><span class="author-title">${this.msg("Statistics")}</span>
			${this.presets({
				[this.msg("Complete a table")]: { view: "table", measures: "mean median", missing: this.values.length ? "rel-count-" + Math.min(...this.values) : null },
				[this.msg("Build a bar chart")]: { view: "bars", measures: this.values.length ? "" : "mean", "show-data": "", missing: frequencies(this.values).map(([v]) => "count-" + v).join(" ") },
				[this.msg("Complete a box plot")]: { view: "box", measures: "min q1 median q3 max", missing: null },
			})}</div>
			<div class="row">
				${linked ? this.msg("Experiment results") : this.select("source", this.msg("Data source"), this.source,
					{ manual: this.msg("Manual"), generated: this.msg("Generated") })}
				${this.select("view", this.msg("Representation"), this.view, views)}
				${this.view === "histogram" ? this.setting("bins", this.msg("Bins"), this.bins, 1, 20) : nothing}
				${this.view !== "list" && !this.needsList ? this.checkbox("show-data", this.msg("Show observations"), this.showData,
					() => this.configure({ "show-data": this.showData ? null : "" })) : nothing}
			</div>
			${linked ? nothing : this.source === "manual"
				? this.setting("data", this.msg("Observations separated by spaces"), this.data)
				: html`<div class="row">
					${this.setting("count", this.msg("Sample size"), this.count, 1, 1000)}
					${this.setting("min", this.msg("Minimum"), this.min)}
					${this.setting("max", this.msg("Maximum"), this.max)}
					<button type="button" class="button" @click=${() => this.configure({ seed: this.seed + 1 })}>${this.msg("New data")}</button>
				</div>`}
			${this.isTask ? html`<details><summary>${this.msg("Measures")}</summary>
				<div class="row">${Object.entries(this.names).map(([id, label]) =>
				this.checkbox("ask-" + id, label, words(this.measures).has(id), () => this.toggleMeasure(id)))}</div></details>
				<span class="helper">${this.msg("Select measures or click values to make them blanks.")}</span>` : nothing}
		</div>`;
	}

	private table(missing: Set<string>) {
		const absolute = this.msg("Frequency");
		const relative = this.msg("Relative frequency");
		return html`<div class="scroll" tabindex="0" role="region" aria-label=${this.msg("Frequency table")}>
			<table><thead><tr><th scope="col">${this.msg("Value")}</th><th scope="col">${absolute}</th><th scope="col">${relative}</th></tr></thead>
				<tbody>${this.rows.map(({ id, label, count }) => html`<tr>
					<th scope="row">${label}</th>
					<td>${this.cell(id, `${absolute} · ${label}`, count, missing.has(id))}</td>
					<td>${this.cell("rel-" + id, `${relative} · ${label}`, count / this.values.length, missing.has("rel-" + id))}</td>
				</tr>`)}</tbody>
			</table>
		</div>`;
	}

	private chart(missing: Set<string>) {
		const max = this.isTask && this.rows.some(row => missing.has(row.id)) ? this.values.length : Math.max(...this.rows.map(row => row.count));
		return html`<div class="scroll" tabindex="0" role="region" aria-label=${this.msg("Frequency")}>
			<div class=${this.view === "histogram" ? "bars histogram" : "bars"}>
				${this.rows.map(({ id, label, count }) => {
					const hidden = missing.has(id);
					const title = `${this.msg("Frequency")} · ${label}`;
					const dots = this.view === "dots" && !(hidden && this.isTask && !this.editing);
					return html`<span>${label}</span>
						${dots ? html`<span class="dots" aria-hidden="true">${Array.from({ length: count }, () => html`<span></span>`)}</span>`
							: this.bar(id, title, count, max, 1, hidden)}
						${this.cell(id, title, count, hidden)}`;
				})}
			</div>
		</div>`;
	}

	private boxPlot() {
		const { min, max } = this.summary;
		const x = (n: number) => 15 + (max === min ? .5 : (n - min) / (max - min)) * 450;
		const [a, b, c, d, e] = boxKeys.map(key => x(this.summary[key]));
		return html`<svg class="boxplot" viewBox="0 0 480 80" role="img" aria-label=${this.msg("Box plot")}>
			<g stroke="currentColor" stroke-width="2">
				<path d=${`M${a} 24v32 M${a} 40H${b} M${d} 40H${e} M${e} 24v32`}/>
				<rect x=${b} y="14" width=${d-b} height="52" fill="currentColor" fill-opacity=".12"/>
				<path d=${`M${c} 14v52`} stroke-width="4"/>
			</g>
		</svg>
		<div class="five">${boxKeys.map(key => html`<span class="entry">${this.names[key]}
			${this.isTask && this.editing
				? html`<button type="button" class="button small" aria-pressed=${String(this.requested.includes(key))}
					@click=${() => this.toggleMeasure(key)}>${this.format(this.summary[key])}</button>`
				: this.requested.includes(key) ? this.field(key, this.names[key], this.summary[key]) : this.format(this.summary[key])}
		</span>`)}</div>`;
	}

	protected renderAnswer() {
		const missing = words(this.missing);
		const requested = this.requested.filter(key => this.view !== "box" || !boxKeys.some(k => k === key));
		return html`${this.editing ? this.author() : nothing}
			${!this.values.length ? html`<span role="status">${this.series || this.hasAttribute("data-from")
				? this.msg("Run the linked experiment to collect data.") : this.msg("Enter a valid set of numbers.")}</span>`
			: html`${this.showList ? html`<ul class="data selectable">${this.values.map((n, i) =>
				html`<li>${this.cell(`data-${i}`, `${this.msg("Value")} ${i + 1}`, n, missing.has(`data-${i}`))}</li>`)}</ul>` : nothing}
				${this.view === "table" ? this.table(missing) : this.view === "box" ? this.boxPlot()
					: this.view !== "list" ? this.chart(missing) : nothing}
				${this.view !== "list" ? html`<span class="helper">${this.msg("Sample size")} · ${this.values.length}</span>` : nothing}
				<div class="summary">${requested.map(key => html`<span class="entry">${this.names[key]}
					${this.field(key, this.names[key], this.summary[key])}</span>`)}</div>
				${requested.includes("modes") ? html`<span class="helper">${this.msg("List all most frequent values separated by semicolons.")}</span>` : nothing}
				${this.editing && this.isTask && !this.solutions.size ? html`<span role="status">${this.msg("Choose at least one answer.")}</span>` : nothing}
			`}`;
	}
}
