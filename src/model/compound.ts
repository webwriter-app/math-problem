/**
 * Answers made of several values, as WeBWorK's MathObjects check them: intervals and their unions, points and
 * vectors (also lists of them), and matrices. Each value inside them is a formula that `parseMath` reads; the
 * structure around the values (brackets, separators, `∪`, rows and cells) is read here.
 */
import type { FormulaSettings, FormulaVerdict } from "./check";
import { checkFormula } from "./check";
import { compareExpr } from "./equivalence";
import { evaluate, MathSyntaxError, parseMath, variablesOf, type Expr, type ParseOptions } from "./expression";
import { parseJson } from "./values";

/** An end of an interval: its value (±Infinity for an unbounded end) and whether it belongs to the interval. */
export type Bound = { value: number; closed: boolean };
export type Interval = { low: Bound; high: Bound };

const OPENERS = "([{⟨";
const CLOSERS = ")]}⟩";

/**
 * The writing of brackets made plain: `\left` and `\right` go, `\lbrack`, `\lbrace`, `\langle` and their kin
 * become the characters, `\cup` and `U` between intervals become `∪`, the empty set `∅` and the real numbers `ℝ`.
 */
function plainBrackets(text: string): string {
	return text
		.trim()
		.replace(/\\(left|right|bigl|bigr|Bigl|Bigr|big|Big)(?![a-zA-Z])\s*\.?/g, "")
		.replace(/\\lbrack(?![a-zA-Z])|\\\[/g, "[")
		.replace(/\\rbrack(?![a-zA-Z])|\\\]/g, "]")
		.replace(/\\lparen(?![a-zA-Z])/g, "(")
		.replace(/\\rparen(?![a-zA-Z])/g, ")")
		.replace(/\\lbrace(?![a-zA-Z])|\\\{/g, "{")
		.replace(/\\rbrace(?![a-zA-Z])|\\\}/g, "}")
		.replace(/\\langle(?![a-zA-Z])|〈/g, "⟨")
		.replace(/\\rangle(?![a-zA-Z])|〉/g, "⟩")
		.replace(/\\cup(?![a-zA-Z])/g, "∪")
		.replace(/([)\]])\s*(?:U|u|cup)\s*(?=[([])/g, "$1∪")
		.replace(/\\(emptyset|varnothing)(?![a-zA-Z])/g, "∅")
		.replace(/\\mathbb\s*\{?\s*R\s*\}?|\\R(?![a-zA-Z])|\\reals(?![a-zA-Z])/g, "ℝ")
		.replace(/\\[,;:! ]|\\quad|~/g, " ")
		.trim();
}

/** Splits text at the separators that stand outside brackets and braces. */
function splitTop(text: string, separators: string): string[] {
	const parts: string[] = [];
	let depth = 0;
	let start = 0;
	for (let index = 0; index < text.length; index++) {
		const char = text[index];
		if (char === "\\" && text[index + 1] && /[{}]/.test(text[index + 1])) {
			index++;
			continue;
		}
		if (OPENERS.includes(char)) depth++;
		else if (CLOSERS.includes(char)) depth--;
		else if (depth === 0 && separators.includes(char)) {
			parts.push(text.slice(start, index));
			start = index + 1;
		}
	}
	parts.push(text.slice(start));
	return parts.map(part => part.trim());
}

/** The separators between the values in brackets: `;` and `|` where the comma is a decimal comma, else also `,`. */
function separatorsFor(options: ParseOptions): string {
	return options.decimalComma ? ";|" : ",;";
}

/** Whether the brackets at both ends of the text belong together, as in `(1, 2)` but not in `(1)(2)`. */
function enclosed(text: string): boolean {
	let depth = 0;
	for (let index = 0; index < text.length; index++) {
		if (OPENERS.includes(text[index])) depth++;
		else if (CLOSERS.includes(text[index])) depth--;
		if (depth === 0 && index < text.length - 1) return false;
	}
	return depth === 0;
}

/** A value inside brackets: a formula without variables, such as `-\infty`, `\pi/2` or `3`. */
function valueOf(text: string, options: ParseOptions): number {
	const expr = parseMath(text, options);
	if (variablesOf(expr).size) throw new MathSyntaxError("variable");
	const value = evaluate(expr);
	if (Number.isNaN(value)) throw new MathSyntaxError("value");
	return value;
}

/**
 * Reads an interval or a union of intervals: `(-\infty, 3]`, `[1, 2) \cup (3, 4]`, `(-inf,-1) U (2,inf)`, a set of
 * numbers such as `{1, 2}`, the real numbers `ℝ` (`\mathbb{R}`, `R`) and the empty set `∅` (`\emptyset`, `{}`).
 * Throws `MathSyntaxError` for anything else, and for an interval whose low end is above its high end.
 */
export function parseIntervals(text: string, options: ParseOptions = {}): Interval[] {
	const plain = plainBrackets(text);
	if (!plain) throw new MathSyntaxError("empty");
	const separators = separatorsFor(options);
	const intervals: Interval[] = [];
	for (const part of splitTop(plain, "∪")) {
		if (part === "∅" || part === "{}") continue;
		if (part === "ℝ" || part === "R") {
			intervals.push({ low: { value: -Infinity, closed: false }, high: { value: Infinity, closed: false } });
			continue;
		}
		const open = part[0];
		const close = part[part.length - 1];
		if (part.length < 2 || !enclosed(part)) throw new MathSyntaxError("interval");
		const inner = splitTop(part.slice(1, -1), separators);
		if (open === "{" && close === "}") {
			for (const item of inner) {
				const value = valueOf(item, options);
				if (!Number.isFinite(value)) throw new MathSyntaxError("interval");
				intervals.push({ low: { value, closed: true }, high: { value, closed: true } });
			}
			continue;
		}
		if (!"([".includes(open) || !")]".includes(close) || inner.length !== 2) throw new MathSyntaxError("interval");
		const low = valueOf(inner[0], options);
		const high = valueOf(inner[1], options);
		if (low > high || low === Infinity || high === -Infinity) throw new MathSyntaxError("interval");
		// An unbounded end never belongs to the interval, however it is written.
		intervals.push({
			low: { value: low, closed: open === "[" && Number.isFinite(low) },
			high: { value: high, closed: close === "]" && Number.isFinite(high) },
		});
	}
	return normalizeIntervals(intervals);
}

/** The intervals sorted, with empty ones left out and overlapping or touching ones joined. */
export function normalizeIntervals(intervals: Interval[]): Interval[] {
	const sorted = intervals
		.filter(({ low, high }) => low.value < high.value || (low.value === high.value && low.closed && high.closed))
		.sort((a, b) => a.low.value - b.low.value || Number(b.low.closed) - Number(a.low.closed));
	const joined: Interval[] = [];
	for (const interval of sorted) {
		const last = joined[joined.length - 1];
		const touches = last && (interval.low.value < last.high.value
			|| (interval.low.value === last.high.value && (interval.low.closed || last.high.closed)));
		if (!touches) {
			joined.push({ low: { ...interval.low }, high: { ...interval.high } });
			continue;
		}
		if (interval.high.value > last.high.value) last.high = { ...interval.high };
		else if (interval.high.value === last.high.value) last.high.closed ||= interval.high.closed;
		if (interval.low.value === last.low.value) last.low.closed ||= interval.low.closed;
	}
	return joined;
}

const num = (value: number): Expr => ({ type: "number", value });

/** Whether two ends are the same: the values within the tolerance, and both closed or both open. */
function sameBound(answer: Bound, solution: Bound, settings: FormulaSettings): boolean {
	return answer.closed === solution.closed && compareExpr(num(answer.value), num(solution.value), settings).correct;
}

/** Compares an interval answer (or a union of intervals) with the solution: the same set of numbers. */
export function checkIntervals(answer: string, solution: string, settings: FormulaSettings = {}): FormulaVerdict {
	let expected: Interval[];
	try {
		expected = parseIntervals(solution);
	} catch (error) {
		return { correct: false, reason: error instanceof MathSyntaxError && error.message === "not-ready" ? "not-ready" : "solution" };
	}
	let given: Interval[];
	try {
		given = parseIntervals(answer, settings);
	} catch {
		return { correct: false, reason: "syntax" };
	}
	const correct = given.length === expected.length
		&& given.every((interval, index) => sameBound(interval.low, expected[index].low, settings) && sameBound(interval.high, expected[index].high, settings));
	return { correct };
}

export type TupleKind = "point" | "vector";

/**
 * Reads a point such as `(1, 2)` or a vector such as `⟨1, 2, 3⟩` (`\langle 1,2,3\rangle`, `<1,2,3>`, and for
 * vectors also `(1, 2, 3)` and `[1, 2, 3]`), or a list of them separated by `;` (or `,` where the comma is no
 * decimal comma). Each item is a list of at least two formulas. Throws `MathSyntaxError` for anything else.
 */
export function parseTuples(text: string, kind: TupleKind, options: ParseOptions = {}): Expr[][] {
	let plain = plainBrackets(text);
	if (kind === "vector") plain = plain.replace(/(^|[,;]\s*)<([^<>]*)>(?=\s*(?:[,;]|$))/g, "$1⟨$2⟩");
	if (!plain) throw new MathSyntaxError("empty");
	const separators = separatorsFor(options);
	const pairs = kind === "point" ? ["()"] : ["⟨⟩", "()", "[]"];
	return splitTop(plain, options.decimalComma ? ";" : ",;").map(item => {
		const delimiters = item[0] + item[item.length - 1];
		if (item.length < 2 || !pairs.includes(delimiters) || !enclosed(item)) throw new MathSyntaxError("tuple");
		const components = splitTop(item.slice(1, -1), separators);
		if (components.length < 2) throw new MathSyntaxError("tuple");
		return components.map(component => parseMath(component, options));
	});
}

/** Compares two tuples component by component, in order. */
function sameTuple(answer: Expr[], solution: Expr[], settings: FormulaSettings): boolean {
	return answer.length === solution.length && answer.every((component, index) => compareExpr(component, solution[index], settings).correct);
}

/** Compares a point or vector answer, or a list of them, with the solution; lists in any order unless `ordered`. */
export function checkTuples(answer: string, solution: string, kind: TupleKind, settings: FormulaSettings = {}): FormulaVerdict {
	let expected: Expr[][];
	try {
		expected = parseTuples(solution, kind);
	} catch (error) {
		return { correct: false, reason: error instanceof MathSyntaxError && error.message === "not-ready" ? "not-ready" : "solution" };
	}
	let given: Expr[][];
	try {
		given = parseTuples(answer, kind, settings);
	} catch {
		return { correct: false, reason: "syntax" };
	}
	if (given.length !== expected.length) return { correct: false };
	if (settings.ordered) return { correct: given.every((tuple, index) => sameTuple(tuple, expected[index], settings)) };
	const used = new Set<number>();
	const match = (index: number): boolean => {
		if (index === expected.length) return true;
		for (let candidate = 0; candidate < given.length; candidate++) {
			if (used.has(candidate) || !sameTuple(given[candidate], expected[index], settings)) continue;
			used.add(candidate);
			if (match(index + 1)) return true;
			used.delete(candidate);
		}
		return false;
	};
	return { correct: match(0) };
}

/** The largest matrix a solution may have, in rows and columns. */
export const MAX_MATRIX = 10;

/**
 * Reads a matrix: JSON rows (`[[1, 2], [3, "\\frac12"]]`) or a LaTeX matrix (`\begin{bmatrix}1&2\\3&4\end{bmatrix}`,
 * also `pmatrix`, `matrix` and `array`, with or without `\left[` … `\right]`). Undefined unless it is rectangular,
 * with 1 to 10 rows and columns and no empty cell.
 */
export function parseMatrix(text: string): string[][] | undefined {
	let rows: string[][] | undefined;
	const json = parseJson(text);
	if (Array.isArray(json)) {
		if (!json.every(row => Array.isArray(row) && row.every(cell => typeof cell === "string" || typeof cell === "number"))) return undefined;
		rows = (json as (string | number)[][]).map(row => row.map(cell => String(cell).trim()));
	} else {
		const environment = /\\begin\{(bmatrix|pmatrix|Bmatrix|vmatrix|matrix|array)\}(?:\{[^{}]*\})?([\s\S]*?)\\end\{\1\}/.exec(text);
		if (!environment) return undefined;
		rows = environment[2]
			.split(/\\\\|\\cr(?![a-zA-Z])/)
			.map(row => row.trim())
			.filter((row, index, all) => row !== "" || index < all.length - 1)
			.map(row => row.split("&").map(cell => cell.trim()));
	}
	const columns = rows[0]?.length ?? 0;
	if (!rows.length || rows.length > MAX_MATRIX || !columns || columns > MAX_MATRIX) return undefined;
	if (rows.some(row => row.length !== columns || row.some(cell => cell === ""))) return undefined;
	return rows;
}

/**
 * Compares the cells of a matrix answer with the solution's, each as a formula; `cells` marks each answer cell
 * right or wrong.
 */
export function checkMatrix(answer: string[][], solution: string, settings: FormulaSettings = {}): FormulaVerdict & { cells?: boolean[][] } {
	const expected = parseMatrix(solution);
	if (!expected) return { correct: false, reason: "solution" };
	if (answer.length !== expected.length || answer.some((row, index) => row.length !== expected[index].length)) return { correct: false, reason: "syntax" };
	let reason: FormulaVerdict["reason"];
	const cells = expected.map((row, rowIndex) => row.map((cell, columnIndex) => {
		const verdict = checkFormula(answer[rowIndex][columnIndex], cell, { ...settings, unit: undefined, answerUnit: undefined });
		if (verdict.reason === "not-ready" || verdict.reason === "solution") reason ??= verdict.reason;
		return verdict.correct;
	}));
	if (reason) return { correct: false, reason };
	return { correct: cells.every(row => row.every(Boolean)), cells };
}
