/** Checking a typed answer against an authored solution, for formula fields and number fields. */
import { compareExpr, type CompareOptions, type Verdict } from "./equivalence";
import { MathSyntaxError, parseMath, type ParseOptions } from "./expression";
import { parseNumber, withinTolerance } from "./numbers";
import { convert, parseUnit, sameUnit } from "./units";

export type FormulaVerdict = Omit<Verdict, "reason"> & {
	reason?: Verdict["reason"] | "syntax" | "solution" | "not-ready";
};

export type FormulaSettings = CompareOptions & ParseOptions;

/** Compares a formula answer with a formula solution, both LaTeX or plain text. */
export function checkFormula(answer: string, solution: string, settings: FormulaSettings = {}): FormulaVerdict {
	let solutionExpr;
	try {
		solutionExpr = parseMath(solution);
	} catch (error) {
		return { correct: false, reason: error instanceof MathSyntaxError && error.message === "not-ready" ? "not-ready" : "solution" };
	}
	let answerExpr;
	try {
		answerExpr = parseMath(answer, settings);
	} catch {
		return { correct: false, reason: "syntax" };
	}
	return compareExpr(answerExpr, solutionExpr, settings);
}

/**
 * Compares a number answer (digits, a decimal point or comma, or a fraction such as `3/4`) with a number
 * solution. With a unit, the learner's unit (or the solution's unit if none is asked) converts first.
 */
export function checkNumber(answer: string, solution: string, settings: FormulaSettings = {}): FormulaVerdict {
	const expected = parseNumber(solution);
	if (expected === undefined) return { correct: false, reason: "solution" };
	const value = parseNumber(answer);
	if (value === undefined) return { correct: false, reason: "syntax" };
	let converted = value;
	if (settings.unit && settings.answerUnit !== undefined) {
		const target = parseUnit(settings.unit);
		if (!settings.answerUnit.trim()) return { correct: false, reason: "unit-missing" };
		const given = parseUnit(settings.answerUnit);
		if (!target || !given) return { correct: false, reason: "unit-unknown" };
		if (settings.strictUnit && !sameUnit(given, target)) return { correct: false, reason: "unit-wrong" };
		const result = convert(value, given, target);
		if (result === undefined) return { correct: false, reason: "unit-wrong" };
		converted = result;
	}
	return { correct: withinTolerance(converted, expected, settings.tolerance ?? 0, settings.toleranceMode) };
}
