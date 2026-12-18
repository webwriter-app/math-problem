/// <reference types="mocha" />
import "mocha/mocha.js";
import { getMochaConfig } from "@webwriter/build/test";
import { assert } from "chai";
import { decryptAttribute, decryptValue, encodeWith, encryptValue, encryptedProperty } from "../src/components/encrypted-property";
import { placeGraphLabels, labelBox, PlaneView } from "../src/components/plane";
import { carriesOf } from "../src/widgets/webwriter-place-value";
import { generateProblems, parseOperations, type ArithmeticSettings } from "../src/model/arithmetic";
import { checkFormula, checkNumber } from "../src/model/check";
import { checkIntervals, checkMatrix, checkTuples, parseIntervals, parseMatrix, parseTuples } from "../src/model/compound";
import { compareExpr } from "../src/model/equivalence";
import { evaluate, functionOf, loadMath, parseMath, toLatex } from "../src/model/expression";
import { featuresOf, sample, strokeToGraph, compareFeatures } from "../src/model/graph";
import { formatFraction, parseNumber, snap } from "../src/model/numbers";
import { Random } from "../src/model/random";
import { acceptsNumber, describe as summarize, distribution, histogram, outcomes, sampleOutcome } from "../src/model/stochastics";
import { convert, parseUnit } from "../src/model/units";
import vectors from "./solution-vectors.json";

mocha.setup(getMochaConfig());

describe("Formulas", function () {
	this.timeout(20000);
	before(() => loadMath());

	it("turns plain-text maths into LaTeX", () => {
		assert.equal(toLatex("sqrt(x^2+1)"), "\\sqrt{x^2+1}");
		assert.equal(toLatex("sin(pi*x)"), "\\sin(\\pi *x)");
		assert.equal(toLatex("x**2 <= 3"), "x^2 \\le  3");
		assert.equal(toLatex("abs(x-1)"), "\\left|x-1\\right|");
		assert.equal(toLatex("e^(x+1)"), "e^{x+1}");
		assert.equal(toLatex("\\sin x"), "\\sin x", "LaTeX stays as it is");
		assert.equal(toLatex("2{,}5"), "2.5");
		assert.equal(toLatex("2,5", { decimalComma: true }), "2.5");
		assert.equal(toLatex("2,5"), "2,5");
	});

	it("evaluates expressions without generated code", () => {
		assert.closeTo(evaluate(parseMath("\\frac{1}{2}x^2"), { x: 4 }), 8, 1e-12);
		assert.closeTo(evaluate(parseMath("\\sqrt[3]{-8}")), -2, 1e-12);
		assert.closeTo(evaluate(parseMath("\\log_2 8")), 3, 1e-12);
		assert.closeTo(evaluate(parseMath("|x|"), { x: -3 }), 3, 1e-12);
		assert.closeTo(evaluate(parseMath("2\\pi")), 2 * Math.PI, 1e-12);
		assert.isNaN(evaluate(parseMath("\\frac{1}{x}"), { x: 0 }) * 0);
		assert.closeTo(functionOf("f(x) = x^2 - 1")!(3), 8, 1e-12);
		assert.closeTo(functionOf("a x + b")!(2, { a: 3, b: 1 }), 7, 1e-12);
	});

	const equivalent: [string, string, object?][] = [
		["2x+1", "1+2x"],
		["2(x+1)", "2x+2"],
		["x^(1/2)", "\\sqrt{x}"],
		["\\sin^2x+\\cos^2x", "1"],
		["y=2x-1", "2x-y=1"],
		["2x=8", "x=4"],
		["4", "x=4"],
		["x=4", "4"],
		["0.5", "\\frac12"],
		["3.14", "\\pi", { tolerance: 0.01 }],
		["2;-2", "-2;2"],
		["x\\le3", "3\\ge x"],
		["-x\\ge -3", "x\\le 3"],
		["e^x", "\\exp(x)"],
		["\\ln(x^2)", "2\\ln(x)", { domain: { x: [0.5, 3] } }],
		["(-8)^(1/3)", "-2"],
		["2{,}5", "2.5"],
	];
	for (const [answer, solution, options] of equivalent) {
		it(`accepts ${answer} for ${solution}`, () => {
			assert.isTrue(compareExpr(parseMath(answer), parseMath(solution), options).correct);
		});
	}

	const different: [string, string, object?][] = [
		["2x+1", "2x+2"],
		["3.1", "\\pi", { tolerance: 0.01 }],
		["2,-2", "-2,2", { ordered: true }],
		["x<3", "x>3"],
		["2y", "2x"],
		["2x", "2x=8"],
		["x^2", "x"],
	];
	for (const [answer, solution, options] of different) {
		it(`rejects ${answer} for ${solution}`, () => {
			assert.isFalse(compareExpr(parseMath(answer), parseMath(solution), options).correct);
		});
	}

	it("tells why an answer is wrong", () => {
		assert.equal(checkFormula("", "1").reason, "syntax");
		assert.equal(checkFormula("2x+", "1").reason, "syntax");
		assert.equal(checkFormula("1", "\\frac{").reason, "solution");
		assert.equal(checkFormula("3", "3", { unit: "m/s" }).reason, "unit-missing");
		assert.equal(checkFormula("3", "3", { unit: "m/s", answerUnit: "kg" }).reason, "unit-wrong");
		assert.equal(checkFormula("3", "3", { unit: "m/s", answerUnit: "blub" }).reason, "unit-unknown");
	});

	it("converts units", () => {
		assert.isTrue(checkFormula("10.8", "3", { unit: "m/s", answerUnit: "km/h" }).correct);
		assert.isTrue(checkFormula("300", "3", { unit: "m", answerUnit: "cm" }).correct);
		assert.isFalse(checkFormula("300", "3", { unit: "m", answerUnit: "cm", strictUnit: true }).correct);
		assert.isTrue(checkFormula("3\\,\\mathrm{m/s}", "3\\,\\mathrm{m/s}").correct);
		assert.isTrue(checkNumber("2,5", "2.5", { unit: "kg", answerUnit: "kg" }).correct);
		assert.isTrue(checkNumber("2500", "2.5", { unit: "kg", answerUnit: "g" }).correct);
		assert.closeTo(convert(36, parseUnit("km/h")!, parseUnit("m/s")!)!, 10, 1e-12);
		assert.closeTo(convert(20, parseUnit("°C")!, parseUnit("K")!)!, 293.15, 1e-9);
		assert.deepEqual(parseUnit("J/(kg*K)")!.dimension, [2, 0, -2, 0, -1, 0, 0]);
		assert.deepEqual(parseUnit("cm²")!.dimension, [2, 0, 0, 0, 0, 0, 0]);
		assert.isUndefined(parseUnit("blub"));
	});
});

describe("Intervals, points, vectors and matrices", function () {
	this.timeout(20000);
	before(() => loadMath());

	it("reads intervals and unions in LaTeX and plain text", () => {
		assert.deepEqual(parseIntervals("(-\\infty, 3]"), [{ low: { value: -Infinity, closed: false }, high: { value: 3, closed: true } }]);
		assert.deepEqual(parseIntervals("\\left[1,2\\right)\\cup\\left(3,\\infty\\right)").map(({ low, high }) => [low.value, high.value]), [[1, 2], [3, Infinity]]);
		assert.deepEqual(parseIntervals("(-inf,-1) U (2,inf)").map(({ low, high }) => [low.value, high.value]), [[-Infinity, -1], [2, Infinity]]);
		assert.deepEqual(parseIntervals("\\lbrack 0, \\frac{\\pi}{2})")[0].high.value, Math.PI / 2);
		assert.deepEqual(parseIntervals("\\emptyset"), []);
		assert.deepEqual(parseIntervals("\\mathbb{R}"), [{ low: { value: -Infinity, closed: false }, high: { value: Infinity, closed: false } }]);
		assert.deepEqual(parseIntervals("\\{1, 2\\}").map(({ low }) => low.value), [1, 2]);
		assert.deepEqual(parseIntervals("[2,5; 3)", { decimalComma: true })[0].low.value, 2.5);
		for (const bad of ["(3, 1)", "1, 2", "(1, 2, 3)", "[a, 2]", "(1, 2) (3, 4)", ""]) assert.throws(() => parseIntervals(bad), undefined, undefined, bad);
	});

	const sameSets: [string, string][] = [
		["(-\\infty,3]", "(-inf, 3]"],
		["[1,2)\\cup(2,3]", "[1,2) U (2,3]"],
		["[1,2]\\cup[2,3]", "[1,3]"],
		["(2,\\infty)\\cup(-\\infty,-1)", "(-\\infty,-1)\\cup(2,\\infty)"],
		["[0,0.5]", "[0,\\frac12]"],
		["(-\\infty,\\infty)", "\\mathbb{R}"],
		["\\{1\\}\\cup(1,2)", "[1,2)"],
	];
	for (const [answer, solution] of sameSets) {
		it(`accepts the interval ${answer} for ${solution}`, () => assert.isTrue(checkIntervals(answer, solution).correct));
	}
	const otherSets: [string, string][] = [
		["(-\\infty,3)", "(-\\infty,3]"],
		["[1,2)\\cup(2,3]", "[1,3]"],
		["(1,2)", "(1,2)\\cup(3,4)"],
		["[0,0.5]", "[0,0.51]"],
	];
	for (const [answer, solution] of otherSets) {
		it(`rejects the interval ${answer} for ${solution}`, () => assert.isFalse(checkIntervals(answer, solution).correct));
	}

	it("tells why an interval answer cannot be checked", () => {
		assert.equal(checkIntervals("x<3", "(-\\infty,3)").reason, "syntax");
		assert.equal(checkIntervals("(1,2)", "(2,1)").reason, "solution");
		assert.isTrue(checkIntervals("[0.99,2]", "[1,2]", { tolerance: 0.02 }).correct);
	});

	it("checks points and vectors component by component", () => {
		assert.equal(parseTuples("(1, 2)", "point").length, 1);
		assert.equal(parseTuples("\\left(1,2\\right); (3,4)", "point").length, 2);
		assert.equal(parseTuples("<1,2,3>", "vector")[0].length, 3);
		assert.throws(() => parseTuples("<1,2>", "point"));
		assert.throws(() => parseTuples("(1)", "point"));
		assert.isTrue(checkTuples("(2, \\frac{1}{2})", "(2, 0.5)", "point").correct);
		assert.isFalse(checkTuples("(0.5, 2)", "(2, 0.5)", "point").correct);
		assert.isTrue(checkTuples("\\langle 1, -2, 3\\rangle", "<1,-2,3>", "vector").correct);
		assert.isTrue(checkTuples("(1, -2, 3)", "\\langle 1,-2,3\\rangle", "vector").correct);
		assert.isTrue(checkTuples("\\langle 2t, 3t+1\\rangle", "\\langle t+t, 1+3t\\rangle", "vector").correct);
		assert.isTrue(checkTuples("(3,4), (1,2)", "(1,2); (3,4)", "point").correct);
		assert.isFalse(checkTuples("(3,4), (1,2)", "(1,2); (3,4)", "point", { ordered: true }).correct);
		assert.isFalse(checkTuples("(1,2)", "(1,2); (3,4)", "point").correct);
		assert.isTrue(checkTuples("(2,5; 1)", "(2.5, 1)", "point", { decimalComma: true }).correct);
		assert.isTrue(checkTuples("(2|1)", "(2, 1)", "point", { decimalComma: true }).correct);
		assert.equal(checkTuples("(1,", "(1,2)", "point").reason, "syntax");
		assert.equal(checkTuples("(1,2)", "[1,2", "point").reason, "solution");
	});

	it("checks matrices cell by cell", () => {
		assert.deepEqual(parseMatrix("[[1, 2], [3, \"\\\\frac12\"]]"), [["1", "2"], ["3", "\\frac12"]]);
		assert.deepEqual(parseMatrix("\\begin{bmatrix}1&2\\\\3&4\\end{bmatrix}"), [["1", "2"], ["3", "4"]]);
		assert.deepEqual(parseMatrix("\\left[\\begin{array}{cc}1 & 0\\cr 0 & 1\\cr\\end{array}\\right]"), [["1", "0"], ["0", "1"]]);
		assert.isUndefined(parseMatrix("[[1, 2], [3]]"));
		assert.isUndefined(parseMatrix("[[1, \"\"]]"));
		assert.isUndefined(parseMatrix("1 2 3"));
		const verdict = checkMatrix([["1", "2"], ["3", "5"]], "[[1, 2], [3, 4]]");
		assert.isFalse(verdict.correct);
		assert.deepEqual(verdict.cells, [[true, true], [true, false]]);
		assert.isTrue(checkMatrix([["0.5", "2/4"]], "\\begin{pmatrix}\\frac12 & 0.5\\end{pmatrix}").correct);
		assert.equal(checkMatrix([["1"]], "[[1, 2]]").reason, "syntax");
		assert.equal(checkMatrix([["1"]], "[[1, 2], [3]]").reason, "solution");
	});
});

describe("Numbers", () => {
	it("reads decimal points, decimal commas, fractions and mixed numbers", () => {
		assert.equal(parseNumber("2.5"), 2.5);
		assert.equal(parseNumber("2,5"), 2.5);
		assert.equal(parseNumber("-3/4"), -0.75);
		assert.equal(parseNumber("1 1/2"), 1.5);
		assert.equal(parseNumber("1.234,5"), 1234.5);
		assert.equal(parseNumber("−7"), -7);
		assert.isUndefined(parseNumber("7+5"));
		assert.isUndefined(parseNumber("abc"));
	});

	it("formats fractions and snaps", () => {
		assert.equal(formatFraction(0.75), "3/4");
		assert.equal(formatFraction(-1.5), "-3/2");
		assert.equal(formatFraction(2), "2");
		assert.equal(snap(0.30000000000000004, 0.1), 0.3);
		assert.equal(snap(2.26, 0.25), 2.25);
	});
});

describe("Generated arithmetic", () => {
	const settings: ArithmeticSettings = {
		kind: "arithmetic", operations: ["add"], min: 1, max: 20, count: 10, seed: 4711,
		equationType: "basic", allowNegative: false, fractions: false,
	};

	it("gives the same problems for the same seed", () => {
		const keys = (seed: number) => generateProblems({ ...settings, seed }).map(problem => problem.key);
		assert.deepEqual(keys(4711), keys(4711));
		assert.notDeepEqual(keys(4711), keys(4712));
		assert.lengthOf(keys(1), 10);
	});

	it("keeps sums, differences and quotients in range", () => {
		const problems = generateProblems({ ...settings, operations: parseOperations("add subtract multiply divide"), count: 50 });
		assert.lengthOf(problems, 50);
		for (const problem of problems) {
			const numbers = problem.terms.filter(term => term.kind === "number").map(term => (term as { value: number }).value);
			const operation = problem.terms.find(term => term.kind === "operator") as { value: string };
			if (operation.value === "divide") {
				assert.isTrue(Number.isInteger(problem.answer), problem.key);
				assert.equal(numbers[0] / numbers[1], problem.answer);
			} else {
				numbers.forEach(value => assert.isTrue(value >= 1 && value <= 20, problem.key));
			}
			if (operation.value === "subtract") assert.isAtLeast(problem.answer, 0, problem.key);
		}
	});

	it("generates linear equations with whole-number solutions", () => {
		for (const equationType of ["basic", "intermediate", "advanced"] as const) {
			const problems = generateProblems({ ...settings, kind: "linear-equation", equationType, count: 20 });
			for (const problem of problems) {
				assert.isTrue(Number.isInteger(problem.answer), problem.key);
				const [left, right] = problem.key.split("=");
				const value = (side: string) => evaluate(parseMathSafe(side), { x: problem.answer });
				assert.closeTo(value(left), value(right), 1e-9, problem.key);
			}
		}
	});

	it("uses the seeded generator", () => {
		const a = new Random(42);
		const b = new Random(42);
		const values = Array.from({ length: 5 }, () => a.int(1, 6));
		assert.deepEqual(values, Array.from({ length: 5 }, () => b.int(1, 6)));
		values.forEach(value => assert.isTrue(value >= 1 && value <= 6));
	});
});

function parseMathSafe(text: string) {
	return parseMath(text.replace(/(\d)x/g, "$1*x"));
}

describe("Graphs", function () {
	this.timeout(20000);
	before(() => loadMath());

	it("finds zeros, the y-intercept and extrema", () => {
		const fn = functionOf("x^2-2x-3")!;
		const features = featuresOf(sample(x => fn(x), -4, 6, 400), 0.1);
		assert.lengthOf(features.zeros, 2);
		assert.closeTo(features.zeros[0], -1, 0.05);
		assert.closeTo(features.zeros[1], 3, 0.05);
		assert.closeTo(features.yIntercept!, -3, 0.01);
		assert.lengthOf(features.extrema, 1);
		assert.equal(features.extrema[0].kind, "min");
		assert.closeTo(features.extrema[0].x, 1, 0.05);
		assert.closeTo(features.extrema[0].y, -4, 0.05);
		assert.deepEqual(features.monotonicity, [-1, 1]);
	});

	it("compares a sketch by its features", () => {
		const fn = functionOf("x^2-2x-3")!;
		const solution = featuresOf(sample(x => fn(x), -4, 6, 240), 0.5);
		const stroke = sample(x => fn(x) + Math.sin(x * 7) * 0.1, -3.5, 5.5, 150);
		const sketch = featuresOf(strokeToGraph(stroke, 10 / 120), 0.5);
		assert.isTrue(compareFeatures(sketch, solution, ["zeros", "y-intercept", "extrema"], 0.5).every(result => result.correct));
		const wrong = featuresOf(strokeToGraph(sample(x => -(fn(x)), -3.5, 5.5, 150), 10 / 120), 0.5);
		assert.isFalse(compareFeatures(wrong, solution, ["extrema"], 0.5)[0].correct);
	});
});

describe("Written calculations", () => {
	it("knows the carries of written addition and the borrows of subtraction", () => {
		assert.deepEqual(carriesOf([347, 285], false, 4), [0, 1, 1, 0]);
		assert.deepEqual(carriesOf([632, 285], true, 3), [0, 1, 1]);
		assert.deepEqual(carriesOf([500, 1], true, 3), [0, 1, 1]);
	});
});

describe("Obfuscated solutions", () => {
	it("uses the format of @webwriter/tasks (version 3) and reads plain text", () => {
		const encrypted = encryptValue("2x+2");
		assert.notInclude(encrypted, "2x+2");
		const bytes = Uint8Array.from(atob(encrypted), char => char.charCodeAt(0));
		assert.equal(bytes[0], 3, "version byte");
		assert.equal(decryptValue(encrypted), "2x+2");
		assert.equal(decryptValue("2x+2"), "2x+2", "plain text stays readable for imports");
		assert.deepEqual(encryptedProperty.fromAttribute!("[1,2]", Object), [1, 2]);
		assert.deepEqual(decryptValue(encryptValue([{ x: 1, y: 2 }])), [{ x: 1, y: 2 }]);
	});

	it("matches the test vectors of the README's specification, for encoders in other languages", () => {
		const bytes = (hex: string) => Uint8Array.from(hex.match(/../g) ?? [], pair => parseInt(pair, 16));
		assert.isAtLeast(vectors.length, 4);
		for (const vector of vectors) {
			assert.equal(encodeWith(vector.value, bytes(vector.key), bytes(vector.padding)), vector.encoded, vector.description);
			assert.equal(decryptAttribute(vector.encoded), vector.value, vector.description);
			assert.equal(encryptedProperty.fromAttribute!(vector.encoded, String), vector.value, vector.description);
		}
		assert.equal(encodeWith("6x-4", bytes("000102030405060708090a0b0c0d0e0f"), bytes("a0c5ea0f3459")), "AwABAgMEBQYHCAkKCwwNDg96oBkFgqYtZlqqDtZVdAPn", "the README's example");
		assert.throws(() => encodeWith("x", new Uint8Array(16), new Uint8Array(1)), RangeError);
		assert.throws(() => decryptAttribute("x+1"));
	});
});

describe("Graph labels", () => {
	it("keeps labels inside the plane and clear of each other and of points", () => {
		const view = new PlaneView({ xMin: -4, xMax: 4, yMin: -2, yMax: 6, xStep: 1, yStep: 1 }, 480);
		// The function-figure snippet: both graphs leave the plane where they intersect, at S₂.
		const point = { x: view.px(2.414), y: view.py(5.828) };
		const occupied = [{ x: point.x - 6, y: point.y - 6, width: 12, height: 12 }, labelBox("S₂", point.x + 7, point.y - 7)];
		const places = placeGraphLabels(view, [{ fn: x => x * x, label: "f" }, { fn: x => 2 * x + 1, label: "g" }], occupied);
		const boxes = places.map((place, index) => {
			assert.isNotNull(place);
			return labelBox(["f", "g"][index], place!.x, place!.y);
		});
		const clip = view.clip;
		const overlap = (a: typeof boxes[0], b: typeof boxes[0]) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
		for (const box of boxes) {
			assert.isTrue(box.x >= clip.x && box.y >= clip.y && box.x + box.width <= clip.x + clip.width && box.y + box.height <= clip.y + clip.height, "inside the plane");
			for (const other of occupied) assert.isFalse(overlap(box, other), "clear of the point and its label");
		}
		assert.isFalse(overlap(boxes[0], boxes[1]), "clear of each other");
		for (const box of boxes) {
			for (const fn of [(x: number) => x * x, (x: number) => 2 * x + 1]) {
				for (let px = box.x; px <= box.x + box.width; px += 1) {
					const y = view.py(fn(view.xAt(px)));
					assert.isFalse(y >= box.y && y <= box.y + box.height, "clear of the graphs");
				}
			}
		}
		assert.deepEqual(placeGraphLabels(view, [{ fn: () => 100, label: "h" }]), [null], "a graph outside the plane has no label");
	});
});

describe("Stochastics", () => {
	it("weighs ordered paths with and without replacement", () => {
		const space = outcomes([3, 2], 2, false, "occurrences", 0);
		assert.deepEqual(space[0].branches, [.6, .5]);
		assert.closeTo(space[0].probability, .3, 1e-12);
		assert.closeTo(outcomes([3, 2], 2, true, "occurrences", 0)[0].probability, .36, 1e-12);
		assert.closeTo(space.reduce((p, o) => p + o.probability, 0), 1, 1e-12);
		assert.deepEqual(outcomes([1, 1], 2, false, "product", 0).map(o => o.value), [2, 2]);
		assert.isEmpty(outcomes([1, 1], 3, false, "sum", 0));
		assert.isEmpty(outcomes([0, 1], 1, true, "sum", 0));
		assert.isEmpty(outcomes(Array(6).fill(1), 8, true, "sum", 0));
	});

	it("groups two dice by sum and samples reproducibly", () => {
		const dice = outcomes(Array(6).fill(1), 2, true, "sum", 0);
		assert.lengthOf(dice, 36);
		assert.closeTo(new Map(distribution(dice)).get(7)!, 1/6, 1e-12);
		const roll = (random: Random) => Array.from({ length: 10 }, () => sampleOutcome(dice, random).value);
		assert.deepEqual(roll(new Random(5)), roll(new Random(5)));
	});

	it("uses interpolated quartiles, all modes and population variance", () => {
		const values = [5, 1, 1, 5];
		assert.deepEqual(summarize(values), { min: 1, q1: 1, median: 3, q3: 5, max: 5, mean: 3, modes: [1, 5], range: 4, variance: 4, deviation: 2 });
		assert.equal(summarize([1, 2, 3, 4]).q1, 1.75);
		assert.deepEqual(values, [5, 1, 1, 5]);
		assert.deepEqual(histogram([0, 1, 2, 3, 4], 2).map(b => b.count), [2, 3]);
		assert.equal(histogram([3, 3], 8)[0].count, 2);
	});

	it("accepts fractions and localized percentages within tolerance", () => {
		assert.isTrue(acceptsNumber("1/6", 1/6, 0));
		assert.isTrue(acceptsNumber("16,67 %", 1/6, .0005));
		assert.isFalse(acceptsNumber("1/0", 0, 1));
		assert.isFalse(acceptsNumber("", 0, 0));
	});
});

mocha.run();
