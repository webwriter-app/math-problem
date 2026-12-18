/// <reference types="mocha" />
import "mocha/mocha.js";
import { connectEffect, getMochaConfig } from "@webwriter/build/test";
import { findQuizTypeById, resultsOf, tasksOf } from "@webwriter/tasks/api";
import "@webwriter/tasks/widgets/webwriter-numeric.js";
import "@webwriter/tasks/widgets/webwriter-quiz-hint.js";
import "@webwriter/tasks/widgets/webwriter-quiz-feedback.js";
import "@webwriter/tasks/widgets/webwriter-quiz-results.js";
import { decryptValue } from "../src/components/encrypted-property";
import { loadMath } from "../src/model/expression";
import "../src/widgets/webwriter-arithmetic";
import "../src/widgets/webwriter-coordinate-plane";
import "../src/widgets/webwriter-formula";
import "../src/widgets/webwriter-geometry";
import dice from "../snippets/random-experiment.html";
import statistics from "../snippets/statistics.html";
import angle from "../snippets/angle.html";
import area from "../snippets/geometry-cloze.html";
import perimeter from "../snippets/perimeter.html";
import polygon from "../snippets/polygon.html";
import triangle from "../snippets/right-triangle.html";
import "../src/widgets/webwriter-hundred-chart";
import "../src/widgets/webwriter-math-problem";
import "../src/widgets/webwriter-number-line";
import "../src/widgets/webwriter-place-value";
import "../src/widgets/webwriter-random-experiment";
import "../src/widgets/webwriter-statistics";
import editingConfig from "../editing-config.json";
import { exports as packageExports } from "../package.json";
import { assert, done, editMode, frame, key, mount, typeFormula, typeText, unmount, until, type Any } from "./helpers";

mocha.setup(getMochaConfig());

const shadow = (el: Element) => (el as Any).shadowRoot as ShadowRoot;
const $ = <T extends Element = HTMLElement>(el: Element, selector: string) => shadow(el).querySelector<T>(selector)!;
const $$ = <T extends Element = HTMLElement>(el: Element, selector: string) => Array.from(shadow(el).querySelectorAll<T>(selector));

async function mountWidget<T = Any>(html: string, selector?: string): Promise<T> {
	const host = mount(html);
	const el = (selector ? host.querySelector(selector) : host.firstElementChild)!;
	await done(el);
	return el as T;
}

describe("Package", () => {
	it("configures every widget and snippet it exports", () => {
		const keys = Object.keys(packageExports).filter(key => key.startsWith("./widgets/") && key.endsWith(".*")).map(key => key.slice(0, -2));
		for (const key of keys) assert.property(editingConfig, key, `editing config of ${key}`);
		for (const key of Object.keys(packageExports).filter(key => key.startsWith("./snippets/"))) {
			const config = (editingConfig as Any)[key.replace(/\.html$/, "")];
			assert.ok(config, `editing config of ${key}`);
			assert.deepEqual(config.dependencies, ["@webwriter/tasks"]);
		}
	});

	it("groups the insertion menu by subject in both languages", () => {
		const snippets = Object.keys(packageExports).filter(key => key.startsWith("./snippets/"));
		const categories = snippets.map(key => (editingConfig as Any)[key.replace(/\.html$/, "")].category);
		for (const [locale, names] of Object.entries({
			en: ["Arithmetic", "Algebra", "Geometry", "Analysis", "Stochastics"],
			de: ["Arithmetik", "Algebra", "Geometrie", "Analysis", "Stochastik"],
		})) {
			const labels = categories.map(category => category[locale]);
			assert.deepEqual(labels.filter((name, i) => name !== labels[i - 1]), names);
		}
		assert.equal(editingConfig["./snippets/linear-equations"].category.en, "Algebra");
		assert.equal(editingConfig["./snippets/function-sketch"].category.en, "Analysis");
		assert.equal(editingConfig["./snippets/right-triangle"].category.en, "Geometry");
	});

	it("names only its own elements, HTML elements and groups in content expressions", () => {
		// The editor drops every widget package when a content expression names an element it does not know, such
		// as the hint of @webwriter/tasks before that package is loaded; the `widget` group takes the hint and feedback.
		const own = Object.keys(packageExports).filter(key => key.startsWith("./widgets/") && key.endsWith(".*")).map(key => key.slice("./widgets/".length, -2));
		const known = new Set([...own, "p", "widget", "flow", "phrasing", "inline", "block", "text"]);
		for (const [key, config] of Object.entries(editingConfig as Record<string, { content?: string }>)) {
			if (typeof config.content !== "string") continue;
			for (const name of config.content.match(/[a-z][a-z0-9-]*/g) ?? []) assert.isTrue(known.has(name), `${key} names ${name}`);
		}
	});
});

describe("Formula answer", function () {
	this.timeout(30000);
	before(() => loadMath());
	afterEach(unmount);

	it("accepts equivalent answers and publishes score and complete", async () => {
		const el = await mountWidget(`<webwriter-formula solution="2x+2"><p slot="prompt">Multiply out 2(x+1).</p></webwriter-formula>`);
		assert.equal(el.signals.score.signal.get(), 0);
		assert.isFalse(el.signals.complete.signal.get());
		typeFormula($(el, "math-input"), "2(x+1)");
		await el.updateComplete;
		$(el, "button.check").click();
		await el.updateComplete;
		assert.equal(el.signals.score.signal.get(), 1);
		assert.isTrue(el.signals.complete.signal.get());
		assert.equal($(el, ".result").dataset.state, "correct");
		$(el, "button.retry").click();
		await el.updateComplete;
		assert.isFalse(el.signals.complete.signal.get());
		typeFormula($(el, "math-input"), "2x+1");
		assert.equal(el.checkAnswer(true), 0);
	});

	it("asks for a unit and converts it", async () => {
		const el = await mountWidget(`<webwriter-formula solution="25" unit="m/s"><p slot="prompt">Speed?</p></webwriter-formula>`);
		typeFormula($(el, "math-input"), "90");
		await el.updateComplete;
		assert.equal(el.checkAnswer(true), 0, "no unit");
		typeText($(el, "input.unit-field"), "km/h");
		assert.equal(el.checkAnswer(true), 1);
	});

	it("reveals hint paragraphs one at a time without changing the document", async () => {
		const el = await mountWidget(`<webwriter-formula solution="1">
			<webwriter-quiz-hint slot="hint"><p>First</p><p>Second</p></webwriter-quiz-hint>
			<p slot="prompt">Q</p>
		</webwriter-formula>`);
		const before = el.outerHTML;
		$(el, "button.show-hint").click();
		await el.updateComplete;
		assert.equal($(el, ".hint-steps").textContent!.trim(), "First");
		$(el, "button.show-hint").click();
		await el.updateComplete;
		assert.include($(el, ".hint-steps").textContent, "Second");
		assert.notOk($(el, "button.show-hint"));
		assert.equal(el.outerHTML, before);
	});

	it("leaves plain solutions alone in read mode and obfuscates them in edit mode", async () => {
		const read = await mountWidget(`<webwriter-formula solution="2x+2"><p slot="prompt">Q</p></webwriter-formula>`);
		assert.equal(read.getAttribute("solution"), "2x+2");
		unmount();
		const host = mount(`<webwriter-formula solution="2x+2"><p slot="prompt">Q</p></webwriter-formula>`);
		const el = host.firstElementChild!;
		editMode(el);
		await done(el);
		await until(() => el.getAttribute("solution") !== "2x+2", "obfuscated solution");
		assert.notInclude(el.getAttribute("solution")!, "2x");
		assert.equal(decryptValue(el.getAttribute("solution")), "2x+2");
	});

	it("writes the author's solution to the document, obfuscated", async () => {
		const host = mount(`<webwriter-formula><p slot="prompt">Q</p></webwriter-formula>`);
		const el = host.firstElementChild as Any;
		editMode(el);
		await done(el);
		const author = await until(() => $(el, ".author math-input"), "solution field");
		typeFormula(author, "x^2-1");
		await until(() => el.hasAttribute("solution"), "solution attribute");
		assert.notInclude(el.getAttribute("solution"), "x^2");
		assert.equal(decryptValue(el.getAttribute("solution")), "x^2-1");
	});

	it("gives the symbol toolbar one Tab stop and exposes both the symbol and its name", async () => {
		const el = await mountWidget(`<webwriter-formula solution="x"><p slot="prompt">Q</p></webwriter-formula>`);
		const root = shadow($(el, "math-input"));
		const strip = await until(() => root.querySelector<HTMLElement>('[role="toolbar"]'), "symbols");
		const buttons = [...strip.querySelectorAll("button")];
		assert.equal(strip.getAttribute("focusgroup"), "toolbar wrap");
		for (const button of buttons) {
			assert.include(button.getAttribute("aria-label"), button.textContent!.trim());
			assert.include(button.getAttribute("aria-label"), button.title);
		}
		if ("focusGroup" in HTMLElement.prototype) return;
		buttons[0].focus();
		buttons[0].dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true }));
		await frame();
		assert.equal(root.activeElement, buttons.at(-1));
		assert.deepEqual(buttons.filter(button => button.tabIndex === 0), [buttons.at(-1)]);
	});

	it("keeps MathLive inside the widget", async () => {
		const sheets = document.adoptedStyleSheets.length;
		const bodyChildren = document.body.children.length;
		const el = await mountWidget(`<webwriter-formula solution="x"><p slot="prompt">Q</p></webwriter-formula>`);
		const input = $(el, "math-input");
		const field = await until(() => shadow(input).querySelector<HTMLElement>("math-field"), "MathLive field", 20000);
		field.focus();
		(field as Any).executeCommand(["insert", "\\frac{1}{2}"]);
		field.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, composed: true, cancelable: true }));
		await frame(5);
		assert.equal(document.body.children.length, bodyChildren + 1, "only the test host");
		assert.equal(document.adoptedStyleSheets.length, sheets, "no document stylesheets");
		assert.isFalse(document.body.classList.contains("ML__fonts-did-not-load"));
		assert.ok([...document.fonts].some(font => font.family.replace(/"/g, "") === "KaTeX_Main"), "bundled fonts");
		const requests = performance.getEntriesByType("resource").map(entry => entry.name);
		const other = requests.filter(url => new URL(url).origin !== location.origin || !/(\.(js|css)|^\/__\w+|^\/favicon\.ico)$/.test(new URL(url).pathname));
		assert.isEmpty(other, `no fonts, sounds or other files from the network: ${other.join(", ")}`);
	});
});

describe("Task Results", function () {
	this.timeout(30000);
	before(() => loadMath());
	afterEach(unmount);

	it("finds, grades and resets the maths tasks, and skips figures", async () => {
		const host = mount(`
			<webwriter-formula id="formula" solution="x=4" points="2"><p slot="prompt">Solve 2x = 8.</p></webwriter-formula>
			<webwriter-coordinate-plane id="figure" mode="display" functions='["x^2"]'><p slot="prompt">A parabola</p></webwriter-coordinate-plane>
			<webwriter-hundred-chart id="chart" solution="[2,4]" size="10"><p slot="prompt">Even numbers</p></webwriter-hundred-chart>
			<webwriter-quiz-results id="results"></webwriter-quiz-results>`);
		const formula = host.querySelector<Any>("#formula")!;
		const chart = host.querySelector<Any>("#chart")!;
		const figure = host.querySelector<Any>("#figure")!;
		const results = host.querySelector<Any>("#results")!;
		for (const el of [formula, chart, figure, results]) await done(el);
		await frame(3);
		assert.strictEqual(resultsOf(formula), results);
		assert.deepEqual(tasksOf(results).map(task => task.id), ["formula", "chart"]);
		typeFormula($(formula, "math-input"), "4");
		$$(chart, "button.cell").find(cell => cell.textContent === "2")!.click();
		await formula.updateComplete;
		const submit = await until(() => $(results, ".submit"), "submit button");
		submit.click();
		await until(() => formula.signals.complete.signal.get(), "submitted");
		assert.equal(formula.signals.score.signal.get(), 1);
		assert.equal(chart.signals.score.signal.get(), 0.5);
		assert.isTrue(chart.signals.complete.signal.get());
		$(results, ".reset").click();
		await until(() => !formula.signals.complete.signal.get(), "reset");
		assert.equal(formula.signals.score.signal.get(), 0);
	});

	it("grades an interactive figure in a problem as a part of the problem", async () => {
		const host = mount(`
			<webwriter-math-problem id="problem">
				<p slot="prompt">Plot P(2|1) and give its distance from the origin.</p>
				<webwriter-coordinate-plane id="plane" solution='[{"x":2,"y":1}]'></webwriter-coordinate-plane>
				<p>|OP| = <webwriter-math-blank type="number" solution="2.236" tolerance="0.01"></webwriter-math-blank></p>
			</webwriter-math-problem>
			<webwriter-quiz-results id="results"></webwriter-quiz-results>`);
		const problem = host.querySelector<Any>("#problem")!;
		const plane = host.querySelector<Any>("#plane")!;
		const results = host.querySelector<Any>("#results")!;
		for (const el of [problem, plane, results, ...problem.blanks]) await done(el);
		await frame(3);
		assert.deepEqual(tasksOf(results).map(task => task.id), ["problem"], "the figure is no task of its own");
		assert.deepEqual(problem.parts, [plane]);
		assert.ok($(plane, ".part"));
		assert.notOk($(plane, ".task-actions"), "no actions of its own");
		assert.notOk($(plane, ".quiz-header"), "no header of its own");
		assert.isFalse(problem.checkValidity(), "the point is still missing");
		typeText(shadow(problem.blanks[0]).querySelector("input")!, "2.24");
		$$(plane, ".controls button")[0].click();
		await plane.updateComplete;
		const handle = await until(() => $(plane, ".handle"), "point");
		key(handle, "ArrowRight", 2);
		await plane.updateComplete;
		assert.isTrue(problem.checkValidity());
		assert.equal(problem.checkAnswer(false), 0.5, "the blank is right, the point (2|0) is not");
		key(handle, "ArrowUp");
		await plane.updateComplete;
		(await until(() => $(results, ".submit"), "submit button")).click();
		await until(() => problem.signals.complete.signal.get(), "submitted");
		assert.equal(problem.signals.score.signal.get(), 1);
		await plane.updateComplete;
		assert.notOk($(plane, ".controls button"), "the figure is locked after submitting");
		$(results, ".reset").click();
		await until(() => !problem.signals.complete.signal.get(), "reset");
		await plane.updateComplete;
		assert.ok($(plane, ".controls button"), "and open again after a reset");
		assert.notOk($(plane, ".handle"), "without the point");
	});

	it("flags unanswered tasks", async () => {
		const host = mount(`
			<webwriter-arithmetic id="a" seed="1" count="2"><p slot="prompt">Q</p></webwriter-arithmetic>
			<webwriter-quiz-results id="results"></webwriter-quiz-results>`);
		const task = host.querySelector<Any>("#a")!;
		const results = host.querySelector<Any>("#results")!;
		await done(task);
		await done(results);
		assert.isFalse(task.checkValidity());
		task.showRequiredWarning(true);
		await task.updateComplete;
		assert.ok($(task, ".badge.warning"));
	});
});

describe("Task types", function () {
	this.timeout(30000);
	before(() => loadMath());
	afterEach(unmount);

	it("turns a task of @webwriter/tasks into a maths task and back, keeping its frame and settings", async () => {
		const host = mount(`<webwriter-numeric label="Q1" points="3">
			<webwriter-quiz-hint slot="hint"><p>Hint</p></webwriter-quiz-hint>
			<p slot="prompt">Prompt</p>
			<webwriter-quiz-feedback slot="feedback"><p>Feedback</p></webwriter-quiz-feedback>
		</webwriter-numeric>`);
		const numeric = host.firstElementChild as Any;
		await done(numeric);
		editMode(numeric);
		await numeric.updateComplete;
		// The popups of @webwriter/tasks look up their anchors a moment later and fail once they are detached.
		await frame(3);
		// The type switcher of @webwriter/tasks lists the maths types and switches with this method.
		numeric.switchType(findQuizTypeById("webwriter-formula"));
		const formula = await until(() => host.querySelector<Any>("webwriter-formula"), "formula");
		await done(formula);
		assert.notOk(host.querySelector("webwriter-numeric"));
		assert.equal(formula.getAttribute("label"), "Q1");
		assert.equal(formula.getAttribute("points"), "3");
		assert.deepEqual(Array.from(formula.children).map(child => (child as HTMLElement).slot), ["hint", "prompt", "feedback"]);
		editMode(formula);
		formula.setAttribute("lang", "de");
		await formula.updateComplete;
		const select = $<HTMLSelectElement>(formula, "select.type-switch");
		const options = Array.from(select.options).map(option => option.value);
		assert.includeMembers(options, ["webwriter-numeric", "webwriter-formula", "webwriter-math-problem", "webwriter-coordinate-plane"]);
		assert.equal(select.value, "webwriter-formula");
		select.value = "webwriter-numeric";
		select.dispatchEvent(new Event("change"));
		const back = await until(() => host.querySelector<Any>("webwriter-numeric"), "numeric");
		assert.notOk(host.querySelector("webwriter-formula"));
		assert.equal(back.getAttribute("points"), "3");
		assert.equal(back.getAttribute("lang"), "de");
		assert.deepEqual(Array.from(back.children).map(child => (child as HTMLElement).slot), ["hint", "prompt", "feedback"]);
		await done(back);
		await frame(3);
	});

	it("keeps the active subject and the prompt when switching modes and tasks", async () => {
		const el = await mountWidget(`<webwriter-arithmetic seed="42"><p slot="prompt">Q</p></webwriter-arithmetic>`);
		const host = el.parentElement;
		editMode(el);
		await done(el);
		const select = $<HTMLSelectElement>(el, "select.type-switch");
		assert.deepEqual(Array.from(select.querySelectorAll("optgroup"), group => group.label).slice(0, 5),
			["Arithmetic", "Algebra", "Geometry", "Analysis", "Stochastics"]);
		const choose = (id: string) => {
			select.value = id;
			select.dispatchEvent(new Event("change"));
		};
		choose("webwriter-linear-equations");
		await done(el);
		assert.equal(el.kind, "linear-equation");
		assert.equal(select.selectedOptions[0].closest("optgroup")?.label, "Algebra");
		choose("webwriter-arithmetic");
		await done(el);
		assert.equal(el.kind, "arithmetic");
		assert.equal(el.getAttribute("seed"), "42");
		choose("webwriter-geometry");
		const geometry = host.firstElementChild;
		await done(geometry);
		assert.equal(geometry.localName, "webwriter-geometry");
		assert.equal(geometry.querySelector("[slot=prompt]").textContent, "Q");
	});

	it("shows graph sketching under Analysis and point plotting under Geometry", async () => {
		const el = await mountWidget('<webwriter-coordinate-plane lang="de" mode="sketch"><p slot="prompt">Q</p></webwriter-coordinate-plane>');
		editMode(el);
		await done(el);
		const select = $<HTMLSelectElement>(el, "select.type-switch");
		assert.equal(select.value, "webwriter-function-sketch");
		assert.equal(select.selectedOptions[0].closest("optgroup")?.label, "Analysis");
		select.value = "webwriter-coordinate-plane";
		select.dispatchEvent(new Event("change"));
		await done(el);
		assert.equal(el.mode, "plot");
		await until(() => select.selectedOptions[0].closest("optgroup")?.label === "Geometrie", "German subject");
	});

	it("has no type switcher in read mode", async () => {
		const el = await mountWidget(`<webwriter-formula solution="1"><p slot="prompt">Q</p></webwriter-formula>`);
		assert.notOk($(el, "select.type-switch"));
	});

	it("publishes signals that Pages can branch on", async () => {
		const el = await mountWidget(`<webwriter-formula solution="1"><p slot="prompt">Q</p></webwriter-formula>`);
		for (const [name, shape] of [["score", "number"], ["complete", "boolean"]]) {
			assert.equal(el.signals[name].shape, shape);
			assert.isFunction(el.signals[name].signal.get);
			assert.notProperty(el.signals[name].signal, "set");
		}
	});
});

describe("Generated arithmetic", function () {
	this.timeout(20000);
	afterEach(unmount);

	it("shows the same problems for the same seed and grades each", async () => {
		const html = `<webwriter-arithmetic seed="4711" count="4" operations="add subtract"><p slot="prompt">Q</p></webwriter-arithmetic>`;
		const el = await mountWidget(html);
		const text = $(el, ".problems").textContent!.replace(/\s+/g, " ");
		const other = await mountWidget(html);
		assert.equal($(other, ".problems").textContent!.replace(/\s+/g, " "), text);
		const problems = el.problems;
		const inputs = $$<HTMLInputElement>(el, "input.number-field");
		assert.lengthOf(inputs, 4);
		typeText(inputs[0], String(problems[0].answer));
		typeText(inputs[1], String(problems[1].answer));
		typeText(inputs[2], String(problems[2].answer + 1));
		assert.equal(el.checkAnswer(true), 0.5);
	});

	it("gets a seed of its own in edit mode, and new problems on request", async () => {
		const host = mount(`<webwriter-arithmetic><p slot="prompt">Q</p></webwriter-arithmetic>`);
		const el = host.firstElementChild as Any;
		editMode(el);
		await done(el);
		const seed = await until(() => el.getAttribute("seed"), "seed attribute");
		el.newProblems();
		await el.updateComplete;
		assert.notEqual(el.getAttribute("seed"), seed);
	});

	it("solves linear equations in a formula field", async () => {
		await loadMath();
		const el = await mountWidget(`<webwriter-arithmetic kind="linear-equation" seed="9" count="2" answer-input="formula"><p slot="prompt">Q</p></webwriter-arithmetic>`);
		const fields = $$(el, "math-input");
		typeFormula(fields[0], `x=${el.problems[0].answer}`);
		typeFormula(fields[1], String(el.problems[1].answer));
		assert.equal(el.checkAnswer(true), 1);
	});
});

describe("Coordinate plane", function () {
	this.timeout(20000);
	before(() => loadMath());
	afterEach(unmount);

	it("grades plotted points from the keyboard", async () => {
		const el = await mountWidget(`<webwriter-coordinate-plane solution='[{"x":2,"y":1}]'><p slot="prompt">Plot (2|1).</p></webwriter-coordinate-plane>`);
		$$(el, ".controls button")[0].click();
		await el.updateComplete;
		const handle = await until(() => $(el, ".handle"), "point");
		key(handle, "ArrowRight", 2);
		key(handle, "ArrowUp");
		await el.updateComplete;
		assert.include($(el, ".coordinates").textContent, "(2 | 1)");
		assert.equal(el.checkAnswer(true), 1);
	});

	it("reads coordinates of marked points", async () => {
		const el = await mountWidget(`<webwriter-coordinate-plane mode="read" marks='[{"x":-3,"y":2,"label":"P"}]'><p slot="prompt">Read P.</p></webwriter-coordinate-plane>`);
		const [x, y] = $$<HTMLInputElement>(el, ".read-fields input");
		typeText(x, "-3");
		typeText(y, "1");
		assert.equal(el.checkAnswer(true), 0.5);
	});

	it("draws a figure without a task card", async () => {
		const el = await mountWidget(`<webwriter-coordinate-plane mode="display" functions='["f(x) = x^2"]'><p slot="prompt">Caption</p></webwriter-coordinate-plane>`);
		await until(() => $(el, "path.graph"), "graph");
		assert.ok($(el, "figure"));
		assert.notOk($(el, ".task-actions"));
		assert.equal($(el, "path.graph").getAttribute("d")!.slice(0, 1), "M");
	});
});

describe("Number line", function () {
	this.timeout(20000);
	afterEach(unmount);

	it("places numbers from the keyboard", async () => {
		const el = await mountWidget(`<webwriter-number-line min="0" max="10" solution="[3]"><p slot="prompt">Place 3.</p></webwriter-number-line>`);
		const svg = $(el, "svg");
		key(svg, "ArrowRight", 3);
		key(svg, "Enter");
		await el.updateComplete;
		assert.equal(el.checkAnswer(true), 1);
	});

	it("checks jumps", async () => {
		const el = await mountWidget(`<webwriter-number-line mode="jumps" min="0" max="20" solution="[8,10,15]"><p slot="prompt">8 + 7</p></webwriter-number-line>`);
		const svg = $(el, "svg");
		key(svg, "ArrowRight", 8);
		key(svg, "Enter");
		key(svg, "ArrowRight", 2);
		key(svg, "Enter");
		key(svg, "ArrowRight", 4);
		key(svg, "Enter");
		await el.updateComplete;
		assert.lengthOf($$(el, ".answer .arc"), 2);
		assert.closeTo(el.checkAnswer(true), 2 / 3, 1e-9);
	});
});

describe("Hundred chart", function () {
	this.timeout(20000);
	afterEach(unmount);

	it("checks filled-in numbers", async () => {
		const el = await mountWidget(`<webwriter-hundred-chart mode="fill" size="20" missing="[7,14]"><p slot="prompt">Q</p></webwriter-hundred-chart>`);
		const inputs = $$<HTMLInputElement>(el, "input");
		assert.lengthOf(inputs, 2);
		typeText(inputs[0], "7");
		typeText(inputs[1], "15");
		assert.equal(el.checkAnswer(true), 0.5);
	});
});

describe("Place-value chart", function () {
	this.timeout(20000);
	afterEach(unmount);

	it("only adds a keyboard stop while the static chart overflows", async () => {
		const el = await mountWidget(`<webwriter-place-value mode="display" start="[0,1,2,3]"></webwriter-place-value>`);
		const chart = $(el, ".chart");
		chart.style.inlineSize = "150px";
		await until(() => chart.tabIndex === 0, "keyboard scrolling");
		assert.isAbove(chart.scrollWidth, chart.clientWidth);
		chart.style.inlineSize = "600px";
		await until(() => !chart.hasAttribute("tabindex"), "no extra stop");
	});

	it("bundles counters", async () => {
		const el = await mountWidget(`<webwriter-place-value start="[0,1,12,3]" solution="223" canonical><p slot="prompt">Q</p></webwriter-place-value>`);
		const tens = $$(el, ".column")[2];
		assert.ok(tens, "tens column");
		const bundle = Array.from(tens.querySelectorAll<HTMLButtonElement>("button")).find(button => button.textContent!.includes("10 → 1"))!;
		bundle.click();
		await el.updateComplete;
		assert.equal(el.checkAnswer(true), 1);
	});

	it("checks written addition with carries", async () => {
		const el = await mountWidget(`<webwriter-place-value mode="add" operands="[347,285]" check-carries><p slot="prompt">Q</p></webwriter-place-value>`);
		const digits = $$<HTMLInputElement>(el, ".row.result input");
		const carries = $$<HTMLInputElement>(el, ".row.carry input");
		// 347 + 285 = 632, written in the last three columns; carries into the tens and hundreds.
		const result = ["", "6", "3", "2"];
		digits.forEach((input, index) => result[index] && typeText(input, result[index]));
		const carryInputs = carries.slice(-2);
		typeText(carryInputs[0], "1");
		typeText(carryInputs[1], "1");
		assert.equal(el.checkAnswer(true), 1);
	});
});

describe("Problem with steps", function () {
	this.timeout(30000);
	before(() => loadMath());
	afterEach(unmount);

	const problem = `<webwriter-math-problem>
		<p slot="prompt">Solve x² − 5x + 6 = 0.</p>
		<p>x₁ = <webwriter-math-blank type="number" solution="2"></webwriter-math-blank>, all: <webwriter-math-blank solution="2; 3"></webwriter-math-blank></p>
		<webwriter-math-step kind="hint"><p>Factorise.</p></webwriter-math-step>
		<webwriter-math-step><p>(x − 2)(x − 3) = 0</p></webwriter-math-step>
	</webwriter-math-problem>`;

	it("gives credit per blank", async () => {
		const el = await mountWidget(problem);
		const [first, second] = el.blanks as Any[];
		await done(first);
		await done(second);
		typeText(shadow(first).querySelector("input")!, "2");
		await until(() => shadow(second).querySelector("math-input"), "formula blank");
		typeFormula(shadow(second).querySelector("math-input")!, "3; 2");
		assert.isTrue(el.checkValidity());
		assert.equal(el.checkAnswer(true), 1);
		typeFormula(shadow(second).querySelector("math-input")!, "3");
		assert.equal(el.checkAnswer(true), 0.5);
	});

	it("reveals steps one at a time", async () => {
		const el = await mountWidget(problem);
		const steps = el.stepElements as Any[];
		await done(steps[0]);
		assert.isFalse(steps[0].checkVisibility());
		$(el, "button.show-step").click();
		await el.updateComplete;
		await steps[0].updateComplete;
		assert.isTrue(steps[0].checkVisibility());
		assert.isFalse(steps[1].checkVisibility());
		$(el, "button.show-step").click();
		await el.updateComplete;
		await steps[1].updateComplete;
		assert.isTrue(steps[1].checkVisibility());
	});

	it("grades a WeBWorK problem as the ingest writes it", async () => {
		const el = await mountWidget(`<webwriter-math-problem steps="after-submit">
			<webwriter-quiz-hint slot="hint"><p>Use the power rule.</p></webwriter-quiz-hint>
			<p slot="prompt">Let <math><mi>f</mi><mo>(</mo><mi>x</mi><mo>)</mo><mo>=</mo><mn>3</mn><msup><mi>x</mi><mn>2</mn></msup><mo>−</mo><mn>4</mn><mi>x</mi><mo>+</mo><mn>1</mn></math>.</p>
			<p>f′(x) = <webwriter-math-blank solution="6x-4" label="f′(x)"></webwriter-math-blank></p>
			<p>f′(2) = <webwriter-math-blank type="number" solution="8" label="f′(2)"></webwriter-math-blank></p>
			<p>At x = 2, f is <webwriter-math-blank type="choice" choices='["increasing","decreasing"]' solution="increasing" label="behaviour at 2"></webwriter-math-blank>.</p>
			<webwriter-math-step><p>Differentiate term by term: (3x²)′ = 6x, (−4x)′ = −4 and (1)′ = 0.</p></webwriter-math-step>
			<webwriter-math-step><p>So f′(x) = 6x − 4.</p></webwriter-math-step>
			<webwriter-math-step><p>f′(2) = 6 · 2 − 4 = 8 &gt; 0, so f is increasing at 2.</p></webwriter-math-step>
			<webwriter-quiz-feedback slot="feedback"><p>The derivative of ax² + bx + c is 2ax + b.</p></webwriter-quiz-feedback>
		</webwriter-math-problem>`);
		const [formula, number, choice] = el.blanks as Any[];
		for (const blank of el.blanks) await done(blank);
		await until(() => shadow(formula).querySelector("math-input"), "formula blank");
		typeFormula(shadow(formula).querySelector("math-input")!, "2(3x-2)");
		typeText(shadow(number).querySelector("input")!, "8");
		const select = shadow(choice).querySelector("select")!;
		select.value = "increasing";
		select.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
		assert.equal(el.checkAnswer(true), 1);
		assert.isFalse((el.stepElements as Any[])[0].checkVisibility(), "the solution waits for submitting");
		$(el, "button.check").click();
		await el.updateComplete;
		await frame(2);
		assert.isTrue(el.signals.complete.signal.get());
		assert.equal(el.signals.score.signal.get(), 1);
		assert.isTrue((el.stepElements as Any[]).every((step: Any) => step.checkVisibility()), "all steps after submitting");
	});

	it("grades intervals, points, vectors and matrices", async () => {
		const el = await mountWidget(`<webwriter-math-problem>
			<p slot="prompt">Answer in the form asked for.</p>
			<p>Where is x² − 1 &gt; 0? <webwriter-math-blank type="interval" solution="(-\\infty,-1)\\cup(1,\\infty)" label="set"></webwriter-math-blank></p>
			<p>Vertex: <webwriter-math-blank type="point" solution="(2, -3)" label="vertex"></webwriter-math-blank></p>
			<p>u + v = <webwriter-math-blank type="vector" solution="\\langle 1, 0, 4\\rangle" label="sum"></webwriter-math-blank></p>
			<p>A + B = <webwriter-math-blank type="matrix" solution="[[1, 2], [0, 3]]" label="sum of the matrices"></webwriter-math-blank></p>
		</webwriter-math-problem>`);
		const [interval, point, vector, matrix] = el.blanks as Any[];
		for (const blank of el.blanks) await done(blank);
		for (const blank of [interval, point, vector]) await until(() => shadow(blank).querySelector("math-input"), "formula field");
		typeFormula(shadow(interval).querySelector("math-input")!, "(1,inf) U (-inf,-1)");
		typeFormula(shadow(point).querySelector("math-input")!, "\\left(2,-3\\right)");
		typeFormula(shadow(vector).querySelector("math-input")!, "<1,0,4>");
		const cells = Array.from(shadow(matrix).querySelectorAll<HTMLInputElement>(".matrix input"));
		assert.equal(cells.length, 4, "a field per cell of the solution");
		assert.equal(cells[3].getAttribute("aria-label"), "Row 2, column 2");
		assert.isFalse(el.checkValidity(), "every cell has to be filled");
		["1", "2", "0", "2"].forEach((value, index) => typeText(cells[index], value));
		assert.isTrue(el.checkValidity());
		assert.equal(el.checkAnswer(true), 0.75);
		await matrix.updateComplete;
		assert.isTrue(shadow(matrix).querySelectorAll(".matrix input")[3].classList.contains("wrong"), "the wrong cell is marked");
		assert.isTrue(shadow(matrix).querySelectorAll(".matrix input")[0].classList.contains("correct"));
		typeText(cells[3], "3");
		assert.equal(el.checkAnswer(true), 1);
		typeFormula(shadow(point).querySelector("math-input")!, "(-3, 2)");
		assert.equal(el.checkAnswer(true), 0.75);
		el.reset();
		await matrix.updateComplete;
		assert.isFalse(matrix.filled);
	});

	it("is not graded without blanks", async () => {
		const el = await mountWidget(`<webwriter-math-problem><p slot="prompt">Read the worked example.</p><webwriter-math-step><p>Step</p></webwriter-math-step></webwriter-math-problem>`);
		assert.isUndefined(el.checkAnswer);
	});
});

describe("Geometry", () => {
	afterEach(unmount);

	for (const [name, markup, answer] of [
		["area", area, "42"], ["perimeter", perimeter, "40"], ["hypotenuse", triangle, "5"], ["angle", angle, "36,9"],
	] as const) {
		it(`measures the ${name} from the exported drawing and resets on retry`, async () => {
			const el = await mountWidget(markup);
			const original = el.outerHTML;
			assert.notOk($(el, ".tools"));
			assert.isFalse(el.checkValidity());
			const input = $<HTMLInputElement>(el, ".measurements input");
			typeText(input, "100");
			assert.equal(el.checkAnswer(false), 0);
			typeText(input, answer);
			$(el, "button.check").click();
			await done(el);
			assert.equal(el.signals.score.signal.get(), 1);
			assert.isTrue(input.disabled);
			$(el, "button.retry").click();
			await done(el);
			assert.equal(input.value, "");
			assert.isFalse(input.disabled);
			assert.equal(el.outerHTML, original);
		});
	}

	it("creates a polygon with pointer input and remeasures it when the scale changes", async () => {
		const el = await mountWidget('<webwriter-geometry mode="area"><p slot="prompt">Q</p></webwriter-geometry>');
		editMode(el);
		await done(el);
		const canvas = $(el, "canvas");
		$$(el, ".tools button")[1].click();
		const rect = canvas.getBoundingClientRect();
		for (const [x, y] of [[300, 200], [700, 200], [700, 500], [300, 200]]) {
			for (const type of ["pointerdown", "pointerup"]) {
				canvas.dispatchEvent(new PointerEvent(type, {
					bubbles: true, clientX: rect.left + rect.width * x / 1000, clientY: rect.top + rect.height * y / 700,
				}));
			}
			await el.updateComplete;
		}
		await done(el);
		assert.equal(JSON.parse(el.getAttribute("figure"))[0].closed, true);
		assert.equal($<HTMLInputElement>(el, ".measurements input").value, "24");
		el.setAttribute("scale", "0.5");
		await done(el);
		assert.equal($<HTMLInputElement>(el, ".measurements input").value, "6");
	});

	it("does not score a broken figure and recovers when its points arrive", async () => {
		const el = await mountWidget(triangle);
		const initial = el.getAttribute("figure");
		const broken = JSON.parse(initial);
		broken[0].children[1].start.id = 99;
		el.setAttribute("figure", JSON.stringify(broken));
		await done(el);
		assert.notOk($(el, ".measurements"));
		assert.isUndefined(el.checkAnswer);
		el.setAttribute("figure", initial);
		await done(el);
		typeText($(el, ".measurements input"), "5");
		assert.equal(el.checkAnswer(true), 1);
	});

	it("grades the named sides individually and as a single quiz part", async () => {
		const host = mount(`<webwriter-math-problem><p slot="prompt">Q</p>${polygon}</webwriter-math-problem><webwriter-quiz-results></webwriter-quiz-results>`);
		const el = host.querySelector("webwriter-geometry")!;
		const problem = host.querySelector<Any>("webwriter-math-problem")!;
		await done(problem);
		await done(el);
		assert.deepEqual(problem.parts, [el]);
		assert.deepEqual(tasksOf(host.querySelector<Any>("webwriter-quiz-results")), [problem]);
		const [a, b] = $$<HTMLInputElement>(el, ".measurements input");
		typeText(a, "7");
		typeText(b, "3");
		assert.equal(problem.checkAnswer!(true), 0.5);
		el.gradingMethod = "pass-fail";
		assert.equal(problem.checkAnswer!(false), 0);
		typeText(b, "2");
		assert.equal(problem.checkAnswer!(true), 1);
	});

	it("keeps tools transient, persists a moved point, and follows external drawing changes", async () => {
		const el = await mountWidget(triangle);
		const initial = el.getAttribute("figure");
		editMode(el);
		await done(el);
		const canvas = $(el, "canvas");
		assert.ok($(el, ".tools"));
		key(canvas, "PageDown", 2);
		await done(el);
		assert.equal(el.getAttribute("figure"), initial);
		key(canvas, "ArrowRight");
		await done(el);
		assert.notEqual(el.getAttribute("figure"), initial);
		const saved = el.outerHTML;
		const changed = $<HTMLInputElement>(el, ".measurements input").value;
		assert.notEqual(changed, "5");
		el.setAttribute("figure", initial);
		await done(el);
		assert.equal($<HTMLInputElement>(el, ".measurements input").value, "5");
		el.setAttribute("mode", "perimeter");
		await done(el);
		assert.equal($<HTMLInputElement>(el, ".measurements input").value, "12");
		el.setAttribute("mode", "display");
		await done(el);
		assert.notOk($(el, ".measurements"));
		assert.notOk($(el, ".quiz-header"));
		unmount();
		const restored = await mountWidget(saved);
		editMode(restored);
		await done(restored);
		assert.equal($<HTMLInputElement>(restored, ".measurements input").value, changed);
	});
});

describe("Stochastics", function () {
	this.timeout(10000);
	afterEach(unmount);

	it("marks ordered pairs, awards credit separately and locks until retry", async () => {
		const el = await mountWidget(dice);
		const saved = el.outerHTML;
		assert.lengthOf($$(el, ".pick"), 36);
		assert.isFalse(el.checkValidity());
		const pairs = $$(el, ".pick");
		for (const i of [5, 10, 15, 20, 25, 30]) pairs[i].click();
		typeText($(el, "#probability"), "1/5");
		assert.equal(el.checkAnswer(false), .5);
		typeText($(el, "#probability"), "1/6");
		$(el, ".check").click();
		await done(el);
		assert.equal(el.signals.score.signal.get(), 1);
		assert.isTrue($<HTMLButtonElement>(el, ".pick").disabled);
		assert.equal(el.outerHTML, saved);
		$(el, ".retry").click();
		await done(el);
		assert.isFalse(el.checkValidity());
		assert.isEmpty($$(el, ".pick[aria-pressed=true]"));
		assert.equal($<HTMLInputElement>(el, "#probability").value, "");
	});

	it("grades observed frequencies against the actual sample and publishes it to statistics", async () => {
		const experiment = await mountWidget(`<webwriter-random-experiment experiment="coins" draws="1" target="1" trials="10" seed="8" answers="frequency probability"></webwriter-random-experiment>`);
		const stats = await mountWidget(`<webwriter-statistics data="3 4" measures="mean"></webwriter-statistics>`);
		const link = connectEffect(stats, "data-from", experiment.signals.results);
		await done(stats);
		assert.isFalse(stats.checkValidity());
		assert.notOk($(experiment, "#frequency"));
		$$(experiment, ".run")[1].click();
		await done(experiment);
		const series = experiment.signals.results.signal.get() as number[];
		assert.lengthOf(series, 10);
		const hits = series.filter(n => n === 1).length;
		typeText($(experiment, "#frequency"), `${hits}/10`);
		typeText($(experiment, "#probability"), "50%");
		assert.equal(experiment.checkAnswer(true), 1);
		typeText($(stats, "#mean"), String(series.reduce((a, b) => a + b) / 10));
		$(stats, ".check").click();
		await done(stats);
		assert.equal(stats.signals.score.signal.get(), 1);
		experiment.reset();
		await done(experiment);
		assert.isEmpty(experiment.signals.results.signal.get());
		assert.equal(stats.signals.score.signal.get(), 1);
		$(stats, ".retry").click();
		await done(stats);
		assert.isFalse(stats.checkValidity());
		link.disconnect();
		await done(stats);
		typeText($(stats, "#mean"), "3,5");
		assert.equal(stats.checkAnswer(true), 1);
	});

	it("uses conditional probabilities, manual events, payoffs and live settings", async () => {
		const el = await mountWidget(`<webwriter-random-experiment experiment="urn" weights="3 2" without-replacement
			view="tree" missing="branch-1-2 branch-2-2" answers="probability expected" payoffs="8 -2"
			comparison="manual" event="1-1" grading-method="pass-fail"></webwriter-random-experiment>`);
		typeText($(el, "#branch-1-2"), "1/2");
		typeText($(el, "#branch-2-2"), "1/4");
		typeText($(el, "#probability"), "0,3");
		typeText($(el, "#expected"), "0");
		assert.equal(el.checkAnswer(false), 0);
		typeText($(el, "#expected"), "1");
		assert.equal(el.checkAnswer(true), 1);
		el.removeAttribute("without-replacement");
		await done(el);
		assert.isFalse(el.checkValidity());
		assert.equal($<HTMLInputElement>(el, "#probability").value, "");
		el.setAttribute("weights", "3 0");
		await done(el);
		assert.isFalse(el.checkValidity());
		assert.notOk($(el, ".run"));
	});

	it("uses the same experiment for chart blanks and object answers", async () => {
		const el = await mountWidget(`<webwriter-random-experiment view="chart" missing="p-7" answers="expected count"></webwriter-random-experiment>`);
		typeText($(el, "#p-7"), "1/6");
		typeText($(el, "#expected"), "7");
		typeText($(el, "#count"), "36");
		assert.equal(el.checkAnswer(true), 1);
		el.view = "objects";
		await done(el);
		assert.notOk($(el, "#p-7"));
		assert.isFalse(el.checkValidity());
	});

	it("checks the exported table, supports editing cells and round-trips the settings", async () => {
		const el = await mountWidget(statistics);
		typeText($(el, "#count-2"), "4");
		typeText($(el, "#rel-count-4"), "40%");
		typeText($(el, "#mean"), "49/15");
		typeText($(el, "#median"), "4");
		assert.equal(el.checkAnswer(true), 1);
		editMode(el);
		await done(el);
		const cells = $$(el, "td button");
		cells[0].click();
		await done(el);
		assert.include(el.getAttribute("missing"), "count-1");
		const saved = el.outerHTML;
		assert.notInclude(saved, "49/15");
		unmount();
		const restored = await mountWidget(saved.replace('contenteditable=""', ""));
		assert.ok($(restored, "#count-1"));
		assert.equal($<HTMLInputElement>(restored, "#mean").value, "");
	});

	it("changes examples in place, preserving prompts and grouping only two choices under Stochastics", async () => {
		const el = await mountWidget(dice);
		editMode(el);
		await done(el);
		const group = $(el, 'optgroup[label="Stochastics"]');
		assert.deepEqual(Array.from(group.children, option => option.getAttribute("value")), ["webwriter-random-experiment", "webwriter-statistics"]);
		const prompt = el.querySelector("p");
		const preset = $<HTMLSelectElement>(el, ".author select");
		preset.selectedIndex = 2;
		preset.dispatchEvent(new Event("change"));
		await done(el);
		assert.equal(el.getAttribute("experiment"), "coins");
		assert.strictEqual(el.querySelector("p"), prompt);
		assert.ok($(el, ".coins"));
		assert.ok($(el, ".run"));
		el.lang = "de";
		await until(() => $(el, 'optgroup[label="Stochastik"]'), "German Stochastics");
	});

	it("accepts generated samples and adjustable charts, including a constant box plot", async () => {
		const el = await mountWidget(`<webwriter-statistics source="generated" min="2" max="2" count="5" view="bars"
			measures="modes" missing="count-2"></webwriter-statistics>`);
		const range = $<HTMLInputElement>(el, 'input[type="range"]');
		typeText(range, "5");
		typeText($(el, "#modes"), "2");
		assert.equal(el.checkAnswer(true), 1);
		el.view = "box";
		await done(el);
		assert.notInclude($(el, ".boxplot").outerHTML, "NaN");
		el.view = "dots";
		await done(el);
		assert.ok($(el, ".bars"));
		el.view = "histogram";
		await done(el);
		assert.ok($(el, ".histogram"));
	});

	it("includes parts in a problem and excludes display figures from the quiz", async () => {
		const host = mount(`<webwriter-math-problem><p slot="prompt">Q</p>
			<webwriter-statistics view="list" measures="mean" data="1 3"></webwriter-statistics>
		</webwriter-math-problem><webwriter-random-experiment mode="display"></webwriter-random-experiment>
		<webwriter-quiz-results></webwriter-quiz-results>`);
		const problem = host.querySelector<Any>("webwriter-math-problem");
		const stats = host.querySelector<Any>("webwriter-statistics");
		const results = host.querySelector<Any>("webwriter-quiz-results");
		const figure = host.querySelector<Any>("webwriter-random-experiment");
		for (const el of [problem, stats, results, figure]) await done(el);
		assert.deepEqual(tasksOf(results), [problem]);
		assert.notOk($(figure, "button"));
		assert.notOk($(stats, ".quiz-header"));
		typeText($(stats, "#mean"), "2");
		assert.equal(problem.checkAnswer(true), 1);
	});
});

mocha.run();
