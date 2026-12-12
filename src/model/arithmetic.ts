/**
 * Generated arithmetic problems, as in H5P's Arithmetic Quiz: sums, differences, products and quotients of
 * numbers in a range, or linear equations to solve for x. The same seed and settings always give the same
 * problems, so a document stays reproducible.
 */
import { Random } from "./random";

export type Operation = "add" | "subtract" | "multiply" | "divide";
export type EquationType = "basic" | "intermediate" | "advanced";

export type ArithmeticSettings = {
	kind: "arithmetic" | "linear-equation";
	operations: Operation[];
	min: number;
	max: number;
	count: number;
	seed: number;
	equationType: EquationType;
	allowNegative: boolean;
	fractions: boolean;
};

/** One side of a problem: a sequence of numbers, operators and the unknown. */
export type Term = { kind: "number"; value: number } | { kind: "operator"; value: Operation | "equals" } | { kind: "unknown"; coefficient: number };

export type Problem = {
	/** The problem in reading order, such as `7`, `+`, `5`; an arithmetic problem ends before its result. */
	terms: Term[];
	/** The correct answer. */
	answer: number;
	/** The plain-text form, such as `7 + 5` or `3x + 4 = 19`, for comparison and labels. */
	key: string;
};

export const OPERATIONS: Operation[] = ["add", "subtract", "multiply", "divide"];

export function parseOperations(value: string): Operation[] {
	const found = value.split(/[\s,]+/).filter((token): token is Operation => (OPERATIONS as string[]).includes(token));
	return found.length ? [...new Set(found)] : ["add"];
}

const SIGNS: Record<Operation | "equals", string> = { add: "+", subtract: "-", multiply: "*", divide: "/", equals: "=" };

/** Writes `+ (−5)` as `− 5` and `+ (−3x)` as `− 3x`. */
function tidy(terms: Term[]): Term[] {
	const result: Term[] = [];
	for (const term of terms) {
		const previous = result.at(-1);
		const negative = (term.kind === "number" && term.value < 0) || (term.kind === "unknown" && term.coefficient < 0);
		if (previous?.kind === "operator" && (previous.value === "add" || previous.value === "subtract") && negative) {
			result[result.length - 1] = { kind: "operator", value: previous.value === "add" ? "subtract" : "add" };
			result.push(term.kind === "number" ? { kind: "number", value: -term.value } : { kind: "unknown", coefficient: -(term as { coefficient: number }).coefficient });
		} else result.push(term);
	}
	return result;
}

/** A problem from its terms: the key is its plain-text form, such as `3x + 4 = 19`. */
function problem(terms: Term[], answer: number): Problem {
	const tidied = tidy(terms);
	const key = tidied.map(term => (term.kind === "number" ? String(term.value)
		: term.kind === "operator" ? SIGNS[term.value]
		: `${term.coefficient === 1 ? "" : term.coefficient === -1 ? "-" : term.coefficient}x`)).join(" ");
	return { terms: tidied, answer, key };
}

const n = (value: number): Term => ({ kind: "number", value });
const op = (value: Operation | "equals"): Term => ({ kind: "operator", value });
const x = (coefficient = 1): Term => ({ kind: "unknown", coefficient });

function arithmetic(random: Random, operation: Operation, min: number, max: number, allowNegative: boolean): Problem {
	let a = random.int(min, max);
	let b = random.int(min, max);
	switch (operation) {
		case "add":
			return problem([n(a), op("add"), n(b)], a + b);
		case "subtract":
			if (!allowNegative && a < b) [a, b] = [b, a];
			return problem([n(a), op("subtract"), n(b)], a - b);
		case "multiply":
			return problem([n(a), op("multiply"), n(b)], a * b);
		case "divide": {
			// The divisor and the quotient come from the range, so the quotient is a whole number.
			if (b === 0) b = max > 0 ? Math.max(1, min) : Math.min(-1, max);
			if (b === 0) b = 1;
			const dividend = a * b;
			return problem([n(dividend), op("divide"), n(b)], a);
		}
	}
}

/** A linear equation whose solution is a whole number in the range, or with `fractions` any fraction. */
function equation(random: Random, type: EquationType, min: number, max: number, fractions: boolean): Problem {
	const coefficient = () => random.int(2, 9) * (random.next() < 0.2 ? -1 : 1);
	const solution = random.int(min, max);
	switch (type) {
		case "basic": {
			const form = random.int(0, 2);
			if (form === 2) {
				const a = coefficient();
				if (fractions) {
					const b = random.int(min, max);
					return problem([x(a), op("equals"), n(b)], b / a);
				}
				return problem([x(a), op("equals"), n(a * solution)], solution);
			}
			const a = random.int(Math.max(1, min), Math.max(2, max));
			return form === 0
				? problem([x(), op("add"), n(a), op("equals"), n(solution + a)], solution)
				: problem([x(), op("subtract"), n(a), op("equals"), n(solution - a)], solution);
		}
		case "intermediate": {
			const a = coefficient();
			const b = random.int(Math.max(1, min), Math.max(2, max));
			const c = fractions ? random.int(min, max) : a * solution + b;
			return problem([x(a), op("add"), n(b), op("equals"), n(c)], (c - b) / a);
		}
		case "advanced": {
			let a = coefficient();
			let c = coefficient();
			if (a === c) c = a + 1;
			if (a < c) [a, c] = [c, a];
			const b = random.int(Math.max(1, min), Math.max(2, max));
			const d = fractions ? random.int(min, max) : (a - c) * solution + b;
			// a·x + b = c·x + d, so x = (d − b) / (a − c).
			return problem([x(a), op("add"), n(b), op("equals"), x(c), op("add"), n(d)], (d - b) / (a - c));
		}
	}
}

/** The problems for the settings: `count` different ones where the range allows. */
export function generateProblems(settings: ArithmeticSettings): Problem[] {
	const random = new Random(settings.seed);
	const min = Math.round(Math.min(settings.min, settings.max));
	const max = Math.round(Math.max(settings.min, settings.max));
	const count = Math.max(1, Math.min(50, Math.round(settings.count) || 1));
	const problems: Problem[] = [];
	const seen = new Set<string>();
	for (let tries = 0; problems.length < count && tries < count * 20; tries++) {
		const next = settings.kind === "linear-equation"
			? equation(random, settings.equationType, min, max, settings.fractions)
			: arithmetic(random, random.pick(settings.operations.length ? settings.operations : ["add"]), min, max, settings.allowNegative);
		// Repeats are allowed only when the range has too few problems.
		if (seen.has(next.key) && tries < count * 10) continue;
		seen.add(next.key);
		problems.push(next);
	}
	return problems;
}
