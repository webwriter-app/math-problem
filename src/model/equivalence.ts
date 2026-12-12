/**
 * Whether a typed formula answers a question: equivalence by evaluation at sample points, as WeBWorK checks
 * formulas. Expressions agree at every sample point; equations and inequalities agree up to a constant factor
 * (a positive one for inequalities, or a negative one with the relation reversed); lists agree item by item;
 * numbers with units agree after conversion.
 */
import { evaluate, variablesOf, type Expr, type Relation } from "./expression";
import { Random } from "./random";
import { convert, parseUnit, sameUnit, type Unit } from "./units";

export type CompareOptions = {
	/** Allowed distance from the solution's value: absolute, or a percentage of it with `toleranceMode: "relative"`. */
	tolerance?: number;
	toleranceMode?: "absolute" | "relative";
	/** The unit that the solution is in when it is not written in the solution, such as `m/s`. */
	unit?: string;
	/** The unit that the learner gave in a separate field. */
	answerUnit?: string;
	/** The unit has to be the solution's unit, not only convertible to it. */
	strictUnit?: boolean;
	/** List items have to be in the solution's order. */
	ordered?: boolean;
	/** Ranges of the sample values per variable; `[-2, 2]` otherwise. */
	domain?: Record<string, [number, number]>;
	seed?: number;
};

export type Verdict = {
	correct: boolean;
	/** Why the answer is wrong, if the reason is worth telling learners. */
	reason?: "unit-missing" | "unit-wrong" | "unit-unknown" | "form";
};

const SAMPLES = 6;
const TRIES = 60;

function tolerated(answer: number, solution: number, options: CompareOptions): boolean {
	if (!Number.isFinite(answer) || !Number.isFinite(solution)) return answer === solution;
	const tolerance = Math.max(0, options.tolerance ?? 0);
	const allowed = Math.max(
		options.toleranceMode === "relative" ? (Math.abs(solution) * tolerance) / 100 : tolerance,
		1e-8 * Math.max(1, Math.abs(solution)),
	);
	return Math.abs(answer - solution) <= allowed;
}

/** Sample points for the variables: up to `SAMPLES` points at which `defined` holds. */
function samplePoints(variables: string[], options: CompareOptions, defined: (scope: Record<string, number>) => boolean) {
	const random = new Random(options.seed ?? 20261212);
	const points: Record<string, number>[] = [];
	for (const fallback of [false, true]) {
		for (let tries = 0; tries < TRIES && points.length < SAMPLES; tries++) {
			const scope: Record<string, number> = {};
			for (const name of variables) {
				const [low, high] = options.domain?.[name] ?? (fallback ? [0.1, 4] : [-2, 2]);
				scope[name] = random.real(low, high);
			}
			if (defined(scope)) points.push(scope);
		}
		if (points.length >= 3) break;
	}
	return points;
}

function sameValue(answer: Expr, solution: Expr, options: CompareOptions): boolean {
	const variables = [...new Set([...variablesOf(solution), ...variablesOf(answer)])];
	if (!variables.length) return tolerated(evaluate(answer), evaluate(solution), options);
	const points = samplePoints(variables, options, scope => Number.isFinite(evaluate(solution, scope)));
	if (points.length < 3) return false;
	// Variables are compared with a relative tolerance only: an absolute one would accept 2x for 2.1x near 0.
	const strict = { ...options, tolerance: options.toleranceMode === "relative" ? options.tolerance : 0 };
	return points.every(scope => tolerated(evaluate(answer, scope), evaluate(solution, scope), strict));
}

const REVERSED: Partial<Record<Relation, Relation>> = { Less: "Greater", LessEqual: "GreaterEqual", Greater: "Less", GreaterEqual: "LessEqual" };

/** Whether two relations hold for the same values: f_answer = k · f_solution for a constant k. */
function sameRelation(answer: Extract<Expr, { type: "relation" }>, solution: Extract<Expr, { type: "relation" }>, options: CompareOptions): boolean {
	const reversed = REVERSED[solution.op] === answer.op;
	if (answer.op !== solution.op && !reversed) return false;
	const difference = (relation: Extract<Expr, { type: "relation" }>) =>
		({ type: "apply", op: "Add", args: [relation.left, { type: "apply", op: "Negate", args: [relation.right] }] }) as Expr;
	const a = difference(answer);
	const s = difference(solution);
	const variables = [...new Set([...variablesOf(s), ...variablesOf(a)])];
	if (!variables.length) {
		// A relation between numbers, such as 2 = 2: both true or both false.
		const truth = (relation: Extract<Expr, { type: "relation" }>) => {
			const value = evaluate(difference(relation));
			return relation.op === "Equal" ? Math.abs(value) < 1e-9 : relation.op === "NotEqual" ? Math.abs(value) >= 1e-9
				: relation.op === "Less" ? value < 0 : relation.op === "LessEqual" ? value <= 0 : relation.op === "Greater" ? value > 0 : value >= 0;
		};
		return truth(answer) === truth(solution);
	}
	const points = samplePoints(variables, options, scope => {
		const value = evaluate(s, scope);
		return Number.isFinite(value) && Math.abs(value) > 1e-6;
	});
	if (points.length < 3) return false;
	let ratio: number | undefined;
	for (const scope of points) {
		const next = evaluate(a, scope) / evaluate(s, scope);
		if (!Number.isFinite(next) || Math.abs(next) < 1e-9) return false;
		if (ratio === undefined) ratio = next;
		else if (Math.abs(next - ratio) > 1e-6 * Math.max(1, Math.abs(ratio))) return false;
	}
	if (ratio === undefined) return false;
	if (solution.op === "Equal" || solution.op === "NotEqual") return true;
	return reversed ? ratio < 0 : ratio > 0;
}

function sameList(answer: Expr[], solution: Expr[], options: CompareOptions): boolean {
	if (answer.length !== solution.length) return false;
	if (options.ordered) return answer.every((item, index) => compareExpr(item, solution[index], options).correct);
	// Each solution item needs its own answer item; the lists are short, so a greedy search with backtracking suffices.
	const used = new Set<number>();
	const match = (index: number): boolean => {
		if (index === solution.length) return true;
		for (let candidate = 0; candidate < answer.length; candidate++) {
			if (used.has(candidate) || !compareExpr(answer[candidate], solution[index], options).correct) continue;
			used.add(candidate);
			if (match(index + 1)) return true;
			used.delete(candidate);
		}
		return false;
	};
	return match(0);
}

function unitOf(text: string | undefined): Unit | undefined | null {
	if (text === undefined || !text.trim()) return null;
	return parseUnit(text);
}

/** Compares an answer with the solution. */
export function compareExpr(answer: Expr, solution: Expr, options: CompareOptions = {}): Verdict {
	// A solution with a unit, written in it or set apart, needs an answer with a convertible unit.
	const solutionUnitText = solution.type === "quantity" ? solution.unit : options.unit;
	const solutionUnit = unitOf(solutionUnitText);
	if (solutionUnit) {
		const answerUnitText = answer.type === "quantity" ? answer.unit : options.answerUnit;
		const answerUnit = unitOf(answerUnitText);
		if (answerUnit === null) return { correct: false, reason: "unit-missing" };
		if (answerUnit === undefined) return { correct: false, reason: "unit-unknown" };
		if (options.strictUnit && !sameUnit(answerUnit, solutionUnit)) return { correct: false, reason: "unit-wrong" };
		const answerValue = evaluate(answer.type === "quantity" ? answer.value : answer);
		const solutionValue = evaluate(solution.type === "quantity" ? solution.value : solution);
		const converted = convert(answerValue, answerUnit, solutionUnit);
		if (converted === undefined) return { correct: false, reason: "unit-wrong" };
		return { correct: tolerated(converted, solutionValue, options) };
	}
	if (answer.type === "quantity") return { correct: false, reason: "unit-wrong" };

	if (solution.type === "list") {
		if (answer.type !== "list") return { correct: solution.items.length === 1 && compareExpr(answer, solution.items[0], options).correct };
		return { correct: sameList(answer.items, solution.items, options) };
	}
	if (answer.type === "list") return { correct: answer.items.length === 1 && compareExpr(answer.items[0], solution, options).correct };

	if (solution.type === "relation" && answer.type === "relation") return { correct: sameRelation(answer, solution, options) };
	// `x = 4` is answered by `4`, and `4` by `x = 4`.
	if (solution.type === "relation") {
		if (solution.op === "Equal" && solution.left.type === "symbol" && !variablesOf(solution.right).has(solution.left.name)) {
			return { correct: sameValue(answer, solution.right, options) };
		}
		return { correct: false, reason: "form" };
	}
	if (answer.type === "relation") {
		if (answer.op === "Equal" && answer.left.type === "symbol" && !variablesOf(solution).has(answer.left.name)) {
			return { correct: sameValue(answer.right, solution, options) };
		}
		return { correct: false, reason: "form" };
	}
	return { correct: sameValue(answer, solution, options) };
}
