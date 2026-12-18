import { registerQuizType } from "@webwriter/tasks/api";
import { css, html, nothing, type PropertyValues } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { classMap } from "lit/directives/class-map.js";
import { name as packageId } from "../../package.json";
import { messageFor } from "../components/localization";
import { MathTask, partialOption, passFailOption, selfAssessmentOption, ungradedOption } from "../components/math-task";
import CanvasManager, { type Figure } from "../geometry/components/canvas-manager/canvas-manager";
import Line from "../geometry/components/elements/line";
import Point from "../geometry/components/elements/point";
import Shape from "../geometry/components/elements/shape";
import Calc from "../geometry/model/calc";
import GeometryIcon from "../icons/geometry.svg";
import { formatNumber, parseNumber, withinTolerance } from "../model/numbers";
import { jsonConverter } from "../model/values";

declare global {
	interface HTMLElementTagNameMap {
		"webwriter-geometry": WebwriterGeometry;
	}
}

type Target = { label: string; value: number; angle?: boolean };

registerQuizType({
	packageId,
	widgetPosition: 18,
	section: "show",
	id: "webwriter-geometry",
	getName: (locale, translate = messageFor(locale)) => translate("Geometry"),
	icon: GeometryIcon,
	createInstance: () => document.createElement("webwriter-geometry"),
	matches: element => element.localName === "webwriter-geometry" && element.getAttribute("mode") !== "display",
});

/**
 * An editable geometry drawing. Learners find the lengths and angles marked with letters, or the area or
 * perimeter of one polygon. Answers are measured from the drawing and rounded to one decimal place.
 * With `mode="display"` the drawing is a figure without answers.
 */
@customElement("webwriter-geometry")
export class WebwriterGeometry extends MathTask {
	static styles = [MathTask.styles, css`
		.drawing {
			inline-size: min(100%, 40rem);
			align-self: center;
			justify-self: center;
			border: 1px solid var(--math-input-border);
			border-radius: var(--math-radius);
			background: var(--math-surface);
			break-inside: avoid;
		}
		canvas {
			background: white;
			display: block;
			inline-size: 100%;
			aspect-ratio: 10 / 7;
			border-radius: inherit;
		}
		canvas[role=application] { touch-action: none; }
		.tools, .measurements, label {
			display: flex;
			flex-wrap: wrap;
			gap: 0.5rem;
			align-items: center;
		}
		.tools {
			padding: 0.5rem;
			border-block-start: 1px solid var(--math-input-border);
			font-size: 0.875rem;
		}
		.measurements { justify-content: center; gap: 1rem; }
		input.field { inline-size: 6rem; }
		@media print { .tools { display: none; } }
	`];

	get options() {
		return this.visibleOptions({
			...super.options,
			mode: {
				type: "select",
				label: this.msg("Activity"),
				options: [
					{ value: "labels", label: this.msg("Missing lengths and angles") },
					{ value: "area", label: this.msg("Area") },
					{ value: "perimeter", label: this.msg("Perimeter") },
					{ value: "display", label: this.msg("Figure (no task)") },
				],
			},
			gradingMethod: {
				type: "select",
				label: this.msg("Grading Method"),
				options: [partialOption(this.msg), passFailOption(this.msg), selfAssessmentOption(this.msg), ungradedOption(this.msg)],
			},
			scale: { type: "number", min: 0.01, step: 0.01, label: this.msg("Units per grid square") },
			hideGrid: { type: "checkbox", label: this.msg("Hide grid") },
			abstractRightAngle: { type: "checkbox", label: this.msg("Mark right angles with a square") },
		});
	}

	/** What to find: named sides and angles (`labels`), `area`, `perimeter`, or no task (`display`). */
	@property({ reflect: true, useDefault: true })
	accessor mode: "labels" | "area" | "perimeter" | "display" = "labels";

	/** The drawing as a JSON array of shapes and divider lines on a 1000 × 700 canvas. */
	@property({ converter: jsonConverter, reflect: true, useDefault: true })
	accessor figure: Figure = [];

	/** Length of one grid interval (50 drawing units). */
	@property({ type: Number, reflect: true, useDefault: true })
	accessor scale = 1;

	/** Omit the grid from the drawing. */
	@property({ type: Boolean, reflect: true, useDefault: true })
	accessor hideGrid = false;

	/** Show measured right angles as squares. */
	@property({ type: Boolean, reflect: true, useDefault: true })
	accessor abstractRightAngle = false;

	/** Partial credit per value, all or nothing, self-assessment or ungraded. */
	@property({ attribute: "grading-method", reflect: true, useDefault: true })
	accessor gradingMethod: "partial" | "pass-fail" | "self-assess" | "ungraded" = "partial";

	private manager?: CanvasManager;
	private canvas?: HTMLCanvasElement;
	private loaded?: Figure;
	@state() private accessor answers: string[] = [];
	@state() private accessor results: boolean[] | undefined;

	protected get isTask() {
		return this.mode !== "display";
	}

	protected get isUngraded() {
		return super.isUngraded || (!this.editing && !this.targets.length);
	}

	private get targets(): Target[] {
		const manager = this.manager;
		if (!manager || !this.isTask || this.loaded !== this.figure) return [];
		const shapes = manager.getChildren().filter(shape => shape instanceof Shape);
		if (this.mode === "area" || this.mode === "perimeter") {
			const polygons = shapes.filter(shape => shape.closed && shape.getPoints().length >= 3);
			if (polygons.length !== 1) return [];
			const points = polygons[0].getPoints();
			return this.mode === "area"
				? [{ label: this.msg("Area"), value: Calc.getAreaOfPolygon(points) * manager.scale ** 2 }]
				: [{ label: this.msg("Perimeter"), value: Calc.getPerimeterOfPolygon(points) * manager.scale }];
		}
		const targets: Target[] = [];
		for (const shape of shapes) {
			for (const item of [...shape.getLines(), ...shape.getPoints()]) {
				if (!item.showLabel || item.labelStyle !== "name" || !item.labelName) continue;
				if (item instanceof Line) {
					targets.push({ label: item.labelName, value: Calc.distance(item.start, item.end) * manager.scale });
				} else {
					const angle = item.getAngle(true);
					if (angle >= 0) targets.push({ label: item.labelName, value: item.showOutsideAngle ? 360 - angle : angle, angle: true });
				}
			}
		}
		return targets.sort((a, b) => a.label.localeCompare(b.label));
	}

	checkValidity() {
		const targets = this.targets;
		return targets.every((_, index) => this.answers[index]?.trim());
	}

	checkAnswer(detailedFeedback: boolean) {
		const correct = this.targets.map(({ value }, index) => {
			const answer = parseNumber(this.answers[index] ?? "");
			return answer !== undefined && withinTolerance(Math.round(answer * 10), Math.round(value * 10));
		});
		this.results = detailedFeedback && !this.isSelfAssessment ? correct : undefined;
		if (!correct.length) return 0;
		const share = correct.filter(Boolean).length / correct.length;
		return this.gradingMethod === "pass-fail" ? Number(share === 1) : share;
	}

	reset() {
		this.answers = [];
		this.results = undefined;
	}

	private printWindow?: Window | null;

	connectedCallback() {
		super.connectedCallback();
		this.printWindow = this.ownerDocument.defaultView;
		this.printWindow?.addEventListener("beforeprint", this.beforePrint);
		this.printWindow?.addEventListener("afterprint", this.afterPrint);
		this.requestUpdate();
	}

	disconnectedCallback() {
		this.printWindow?.removeEventListener("beforeprint", this.beforePrint);
		this.printWindow?.removeEventListener("afterprint", this.afterPrint);
		this.printWindow = null;
		this.manager?.unmount();
		this.manager = undefined;
		super.disconnectedCallback();
	}

	private beforePrint = () => this.manager?.beginPrint();
	private afterPrint = () => this.manager?.endPrint();

	protected updated(changed: PropertyValues) {
		super.updated(changed);
		if (!this.isConnected) return;
		const canvas = this.renderRoot.querySelector("canvas")!;
		if (!this.manager || canvas !== this.canvas || this.manager.editing !== this.editing || this.loaded !== this.figure) {
			this.manager?.unmount();
			this.canvas = canvas;
			const manager = new CanvasManager(canvas, this.msg, this.editing);
			this.manager = manager;
			this.loaded = this.figure;
			try {
				manager.load(this.figure ?? []);
			} catch {
				// An incomplete drawing may arrive through a paste or a remote update.
				manager.load([]);
			}
			manager.addEventListener("selectionupdate", () => this.requestUpdate());
			manager.addEventListener("modeupdate", () => this.requestUpdate());
			this.requestUpdate();
		}
		if (changed.has("figure") || changed.has("mode") || changed.has("scale")) {
			this.reset();
			if (this.submitted) this.resetFeedback();
		}
		const scale = this.scale > 0 && Number.isFinite(this.scale) ? this.scale : 1;
		if (this.manager.scaleFactor !== scale) {
			this.manager.setScale(scale);
			this.requestUpdate();
		}
		if (this.manager.showGrid === this.hideGrid) this.manager.toggleGrid(!this.hideGrid);
		this.manager.abstractRightAngle = this.abstractRightAngle;
		this.manager.requestRedraw();
	}

	private save() {
		if (!this.isConnected || !this.editing || this.loaded !== this.figure) return;
		const drawing = this.manager?.changes();
		if (drawing) {
			this.loaded = drawing;
			this.figure = drawing;
		}
		this.requestUpdate();
	}

	private keyDown(event: KeyboardEvent) {
		const manager = this.manager;
		if (!manager || !this.editing || event.ctrlKey || event.metaKey || event.key === "Tab") return;
		manager.setKeys(event);
		switch (event.key) {
			case "Delete": case "Backspace": manager.deleteSelection(); break;
			case "Escape": manager.cancel(); break;
			case "s": manager.mode = "select"; break;
			case "c": manager.mode = "create"; break;
			case "d": manager.mode = "divider"; break;
			case "A": manager.selectAll(); break;
			default: if (!manager.handleKey(event)) return;
		}
		event.preventDefault();
		event.stopPropagation();
		this.save();
	}

	private Tools(manager: CanvasManager) {
		const selected = manager.selected.length === 1 ? manager.selected[0] : undefined;
		const tools = [
			["select", this.msg("Select")],
			["create", this.msg("Draw polygon")],
			["divider", this.msg("Divider")],
		] as const;
		return html`<div class="tools" role="group" aria-label=${this.msg("Drawing tools")}>
			${tools.map(([mode, label]) => html`<button type="button" class="button ${manager.mode === mode ? "primary" : ""}"
				aria-pressed=${manager.mode === mode} @click=${() => { manager.mode = mode; }}>${label}</button>`)}
			<button class="button" type="button" ?disabled=${!manager.selected.length}
				@click=${() => { manager.deleteSelection(); this.save(); }}>${this.msg("Delete")}</button>
			${manager.mode === "select" && (selected instanceof Line || (selected instanceof Point && selected.getAngle() >= 0)) ? this.LabelControl(selected) : nothing}
			${selected ? html`<label>${this.msg("Color")}
				<input type="color" .value=${(selected instanceof Line ? selected.stroke : selected.fill === "transparent" ? "#2563eb" : selected.fill).slice(0, 7)}
					@change=${(event: Event) => {
						const color = (event.target as HTMLInputElement).value;
						if (selected instanceof Line) selected.setStroke(color);
						else selected.setFill(selected instanceof Shape ? color + "50" : color);
						this.save();
					}} /></label>` : nothing}
		</div>`;
	}

	private LabelControl(item: Point | Line) {
		const point = item instanceof Point;
		const letters = point ? "αβγδεζηθικλμνξοπρστυφχψω" : "abcdefghijklmnopqrstuvwxyz";
		const used = new Set(this.targets.map(target => target.label));
		const current = !item.showLabel ? "" : item.labelStyle === "value" ? "value" : item.labelName;
		return html`<label>${point ? this.msg("Angle") : this.msg("Length")}
			<select class="field" @change=${(event: Event) => {
				const value = (event.target as HTMLSelectElement).value;
				item.shouldShowLabel(Boolean(value));
				if (value === "value") item.setLabelStyle("value");
				else if (value) item.setLabelName(value);
				this.save();
			}}>
				<option value="" ?selected=${!current}>${this.msg("Hidden")}</option>
				<option value="value" ?selected=${current === "value"}>${this.msg("Show value")}</option>
				<optgroup label=${this.msg("Find the missing value")}>
					${Array.from(letters, letter => html`<option value=${letter} ?disabled=${letter !== current && used.has(letter)} ?selected=${current === letter}>${letter}</option>`)}
				</optgroup>
			</select>
		</label>${point ? html`<label><input type="checkbox" .checked=${item.showOutsideAngle}
			@change=${() => { item.showOutsideAngle = !item.showOutsideAngle; this.manager?.requestRedraw(); this.save(); }} />
			${this.msg("Flip angle")}</label>` : nothing}`;
	}

	private Measurements() {
		if (!this.isTask) return nothing;
		const targets = this.targets;
		if (!targets.length) {
			if (!this.editing) return nothing;
			return html`<p class="helper">${this.mode === "labels"
				? this.msg("Select a side or corner and assign a letter to create an answer field.")
				: this.msg("Draw one closed polygon.")}</p>`;
		}
		return html`
			<div class="measurements">${targets.map(({ label, value, angle }, index) => html`
				<label><b>${label}</b> =
					<input type="text" inputmode="decimal" autocomplete="off" ?disabled=${this.locked}
						class=${classMap({ field: true, correct: this.results?.[index] === true, wrong: this.results?.[index] === false })}
						.value=${this.editing ? formatNumber(value, this.locale, 1) : this.answers[index] ?? ""}
						@input=${(event: Event) => {
							const answers = [...this.answers];
							answers[index] = (event.target as HTMLInputElement).value;
							this.answers = answers;
							this.showRequiredWarning(false);
						}} />${angle ? "°" : nothing}
				</label>`)}</div>
			<p class="helper">${this.msg("Round to one decimal place if needed.")}</p>`;
	}

	protected renderAnswer() {
		return html`<div class="drawing" @pointerup=${this.save} @pointercancel=${this.save}>
			<canvas part="canvas" tabindex=${this.editing ? 0 : -1} role=${this.editing ? "application" : "img"}
				aria-label=${this.msg("Geometry drawing")} @keydown=${this.keyDown}
				@keyup=${(event: KeyboardEvent) => this.manager?.setKeys(event)}
				@blur=${() => this.manager?.hideKeyboardCursor()}></canvas>
			${this.editing && this.manager ? this.Tools(this.manager) : nothing}
		</div>
		${this.Measurements()}`;
	}
}
