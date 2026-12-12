/**
 * Formulas: authored and typed maths in LaTeX (or plain text such as `sqrt(x)/2`), parsed by the Cortex Compute
 * Engine's LaTeX syntax into MathJSON and turned into a small expression tree that this module evaluates
 * numerically. No code is generated or evaluated: the tree is interpreted.
 */

export type Relation = "Equal" | "NotEqual" | "Less" | "LessEqual" | "Greater" | "GreaterEqual";

export type Expr =
	| { type: "number"; value: number }
	| { type: "symbol"; name: string }
	| { type: "apply"; op: string; args: Expr[] }
	| { type: "quantity"; value: Expr; unit: string }
	| { type: "list"; items: Expr[] }
	| { type: "relation"; op: Relation; left: Expr; right: Expr };

export class MathSyntaxError extends Error {}

type LatexParser = (latex: string) => unknown;
let parser: LatexParser | undefined;
let loading: Promise<void> | undefined;

/** Loads the LaTeX parser once. The widgets call it when they connect, so it is ready when learners answer. */
export function loadMath(): Promise<void> {
	loading ??= import("@cortex-js/compute-engine/latex-syntax").then(module => {
		parser = module.parse as LatexParser;
	}).catch(error => {
		loading = undefined;
		throw error;
	});
	return loading;
}

/** Whether `parseMath` can run. */
export function mathReady(): boolean {
	return parser !== undefined;
}

const ALIASES: Record<string, string> = { asin: "arcsin", acos: "arccos", atan: "arctan" };

/** The index of the parenthesis that closes the one at `open`, or -1. */
function closing(text: string, open: number): number {
	let depth = 0;
	for (let index = open; index < text.length; index++) {
		if (text[index] === "(") depth++;
		else if (text[index] === ")" && --depth === 0) return index;
	}
	return -1;
}

/** Replaces `name(` … `)` calls, from the innermost outwards, with `before` … `after`. */
function replaceCalls(text: string, pattern: RegExp, wrap: (name: string, inner: string) => string): string {
	for (let guard = 0; guard < 100; guard++) {
		pattern.lastIndex = 0;
		const match = pattern.exec(text);
		if (!match) return text;
		const open = match.index + match[0].length - 1;
		const end = closing(text, open);
		if (end < 0) return text;
		text = text.slice(0, match.index) + wrap(match[1], text.slice(open + 1, end)) + text.slice(end + 1);
	}
	return text;
}

/**
 * Turns plain-text maths into LaTeX that the parser reads: `sqrt(x)` into `\sqrt{x}`, `sin(x)` into `\sin(x)`,
 * `abs(x)` into `|x|`, `pi` into `\pi`, `x^(n+1)` into `x^{n+1}`, `**` into `^` and `<=` into `\le`. LaTeX passes
 * unchanged. A decimal comma written by the formula field (`2{,}5`) becomes a point, and with `decimalComma` (in
 * German, for example) also a plain comma between digits (`2,5`); lists then use semicolons (`2; 5`).
 */
export type ParseOptions = { decimalComma?: boolean };

export function toLatex(text: string, options: ParseOptions = {}): string {
	let latex = text
		.trim()
		.replace(/(\d)\{,\}(?=\d)/g, "$1.")
		.replace(/[−–]/g, "-")
		.replace(/[·×]/g, "\\cdot ")
		.replace(/÷/g, "\\div ")
		.replace(/π/g, "\\pi ")
		.replace(/∞/g, "\\infty ")
		.replace(/≤|<=/g, "\\le ")
		.replace(/≥|>=/g, "\\ge ")
		.replace(/≠|!=/g, "\\ne ")
		.replace(/\*\*/g, "^")
		.replace(/[²³]/g, digit => (digit === "²" ? "^2" : "^3"));
	if (options.decimalComma) latex = latex.replace(/(\d),(?=\d)/g, "$1.");
	latex = replaceCalls(latex, /(?<![\\a-zA-Z])(sqrt)\s*\(/, (_, inner) => `\\sqrt{${inner}}`);
	latex = replaceCalls(latex, /(?<![\\a-zA-Z])(abs)\s*\(/, (_, inner) => `\\left|${inner}\\right|`);
	latex = latex.replace(/(?<![\\a-zA-Z])(asin|acos|atan|arcsin|arccos|arctan|sinh|cosh|tanh|sin|cos|tan|cot|sec|csc|ln|log|exp)(?=\s*\()/g,
		name => `\\${ALIASES[name] ?? name}`);
	latex = latex.replace(/(?<![\\a-zA-Z])pi(?![a-zA-Z])/g, "\\pi ");
	latex = latex.replace(/(?<![\\a-zA-Z])(infinity|inf)(?![a-zA-Z])/g, "\\infty ");
	latex = replaceCalls(latex, /\^\s*(\()/, (_, inner) => `^{${inner}}`);
	return latex;
}

const CONSTANTS: Record<string, number> = {
	Pi: Math.PI,
	ExponentialE: Math.E,
	e: Math.E,
	PositiveInfinity: Infinity,
	NegativeInfinity: -Infinity,
	ComplexInfinity: NaN,
	ImaginaryUnit: NaN,
	Nothing: NaN,
};

const RELATIONS = new Set<string>(["Equal", "NotEqual", "Less", "LessEqual", "Greater", "GreaterEqual"]);

const num = (value: number): Expr => ({ type: "number", value });
const apply = (op: string, ...args: Expr[]): Expr => ({ type: "apply", op, args });

function numberFrom(text: string): number {
	const repeating = /^([+-]?)(\d*)\.(\d*)\((\d+)\)$/.exec(text);
	if (repeating) {
		const [, sign, whole, fixed, period] = repeating;
		const base = Number(`${whole || "0"}.${fixed || "0"}`);
		const value = base + Number(period) / (10 ** fixed.length * (10 ** period.length - 1));
		return sign === "-" ? -value : value;
	}
	const value = Number(text.replace(/^\+/, "").replace(/(Infinity)$/, "Infinity"));
	return Number.isNaN(value) && text !== "NaN" ? NaN : value;
}

/** A unit written in the formula, such as `["Divide","m","s"]`, as text for `parseUnit`. */
function unitText(node: unknown): string {
	if (typeof node === "string") return node.replace(/^'(.*)'$/, "$1");
	if (typeof node === "number") return String(node);
	if (node && typeof node === "object" && !Array.isArray(node)) {
		const value = node as Record<string, unknown>;
		if (typeof value.sym === "string") return value.sym;
		if (typeof value.str === "string") return value.str;
		if (typeof value.num === "string") return value.num;
		if (Array.isArray(value.fn)) return unitText(value.fn);
	}
	if (!Array.isArray(node) || !node.length) throw new MathSyntaxError("unit");
	const [head, ...args] = node;
	switch (head) {
		case "__unit__":
		case "Delimiter":
			return unitText(args[0]);
		case "Divide":
			return `${unitText(args[0])}/(${unitText(args[1])})`;
		case "Multiply":
		case "InvisibleOperator":
			return args.map(unitText).join("*");
		case "Power":
			return `${unitText(args[0])}^${unitText(args[1])}`;
		case "Negate":
			return `-${unitText(args[0])}`;
		default:
			throw new MathSyntaxError("unit");
	}
}

/** Converts parsed MathJSON into an expression tree; throws `MathSyntaxError` for errors and empty input. */
export function fromMathJson(node: unknown): Expr {
	if (typeof node === "number") return num(node);
	if (typeof node === "string") {
		if (/^'.*'$/.test(node)) throw new MathSyntaxError("string");
		if (node === "Nothing") throw new MathSyntaxError("empty");
		return { type: "symbol", name: node };
	}
	if (node && typeof node === "object" && !Array.isArray(node)) {
		const value = node as Record<string, unknown>;
		if (typeof value.num === "string") return num(numberFrom(value.num));
		if (typeof value.sym === "string") return fromMathJson(value.sym);
		if (typeof value.str === "string") throw new MathSyntaxError("string");
		if (Array.isArray(value.fn)) return fromMathJson(value.fn);
		throw new MathSyntaxError("unknown");
	}
	if (!Array.isArray(node) || !node.length || typeof node[0] !== "string") throw new MathSyntaxError("unknown");
	const [head, ...raw] = node as [string, ...unknown[]];
	if (head === "Error") throw new MathSyntaxError("error");
	if (head === "__unit__") return { type: "quantity", value: num(1), unit: unitText(raw[0]) };
	if (head === "Quantity") return { type: "quantity", value: fromMathJson(raw[0]), unit: unitText(raw[1]) };
	if (head === "Delimiter") {
		if (!raw.length) throw new MathSyntaxError("empty");
		const body = raw[0];
		if (Array.isArray(body) && body[0] === "Sequence") {
			const items = body.slice(1).map(fromMathJson);
			return items.length === 1 ? items[0] : { type: "list", items };
		}
		return fromMathJson(body);
	}
	if (head === "Sequence" || head === "List" || head === "Tuple" || head === "Pair" || head === "Set") {
		const items = raw.map(fromMathJson);
		if (!items.length) throw new MathSyntaxError("empty");
		return items.length === 1 && head === "Sequence" ? items[0] : { type: "list", items };
	}
	const args = raw.map(fromMathJson);
	if (RELATIONS.has(head)) {
		if (args.length !== 2) throw new MathSyntaxError("relation");
		return { type: "relation", op: head as Relation, left: args[0], right: args[1] };
	}
	switch (head) {
		case "InvisibleOperator": {
			const units = args.filter(arg => arg.type === "quantity");
			const factors = args.filter(arg => arg.type !== "quantity");
			if (units.length > 1) throw new MathSyntaxError("unit");
			const value = factors.length === 0 ? num(1) : factors.length === 1 ? factors[0] : apply("Multiply", ...factors);
			if (units.length === 1) {
				const unit = units[0] as Extract<Expr, { type: "quantity" }>;
				return { type: "quantity", value: factors.length ? value : unit.value, unit: unit.unit };
			}
			return value;
		}
		case "Subtract":
			return args.length === 1 ? apply("Negate", args[0]) : apply("Add", args[0], ...args.slice(1).map(arg => apply("Negate", arg)));
		case "Rational":
			return apply("Divide", args[0], args[1] ?? num(1));
		case "Half":
			return apply("Divide", args[0], num(2));
		case "Square":
			return apply("Power", args[0], num(2));
		case "Degrees":
			return apply("Multiply", args[0], num(Math.PI / 180));
		default:
			return apply(head, ...args);
	}
}

/** Parses LaTeX or plain-text maths. Throws `MathSyntaxError` if the text is empty or not well-formed. */
export function parseMath(text: string, options: ParseOptions = {}): Expr {
	if (!parser) throw new MathSyntaxError("not-ready");
	const latex = toLatex(text, options);
	if (!latex) throw new MathSyntaxError("empty");
	return fromMathJson(parser(latex));
}

/** Like `parseMath`, but undefined instead of an error. */
export function tryParseMath(text: string, options: ParseOptions = {}): Expr | undefined {
	try {
		return parseMath(text, options);
	} catch {
		return undefined;
	}
}

function factorial(value: number): number {
	if (!Number.isInteger(value) || value < 0 || value > 170) return NaN;
	let result = 1;
	for (let i = 2; i <= value; i++) result *= i;
	return result;
}

function root(value: number, degree: number): number {
	if (value < 0 && Number.isInteger(degree) && Math.abs(degree) % 2 === 1) return -((-value) ** (1 / degree));
	return value ** (1 / degree);
}

function power(base: number, exponent: number): number {
	// A negative base with an exponent that is a fraction with odd denominator, such as (-8)^(1/3).
	if (base < 0 && !Number.isInteger(exponent)) {
		for (const denominator of [3, 5, 7, 9]) {
			const numerator = exponent * denominator;
			if (Math.abs(numerator - Math.round(numerator)) < 1e-9) {
				const magnitude = Math.abs(base) ** exponent;
				return Math.round(numerator) % 2 === 0 ? magnitude : -magnitude;
			}
		}
	}
	return base ** exponent;
}

const UNARY: Record<string, (x: number) => number> = {
	Negate: x => -x,
	Sqrt: Math.sqrt,
	Abs: Math.abs,
	Exp: Math.exp,
	Ln: Math.log,
	Lb: Math.log2,
	Lg: Math.log10,
	Sin: Math.sin,
	Cos: Math.cos,
	Tan: Math.tan,
	Cot: x => 1 / Math.tan(x),
	Sec: x => 1 / Math.cos(x),
	Csc: x => 1 / Math.sin(x),
	Arcsin: Math.asin,
	Arccos: Math.acos,
	Arctan: Math.atan,
	Arccot: x => Math.PI / 2 - Math.atan(x),
	Sinh: Math.sinh,
	Cosh: Math.cosh,
	Tanh: Math.tanh,
	Arsinh: Math.asinh,
	Arcosh: Math.acosh,
	Artanh: Math.atanh,
	Floor: Math.floor,
	Ceil: Math.ceil,
	Round: Math.round,
	Sign: Math.sign,
	Factorial: factorial,
};

/** The numeric value of an expression for the given variable values; NaN where it is undefined. */
export function evaluate(expr: Expr, scope: Record<string, number> = {}): number {
	switch (expr.type) {
		case "number":
			return expr.value;
		case "symbol":
			if (Object.hasOwn(scope, expr.name)) return scope[expr.name];
			return Object.hasOwn(CONSTANTS, expr.name) ? CONSTANTS[expr.name] : NaN;
		case "quantity":
			return evaluate(expr.value, scope);
		case "list":
		case "relation":
			return NaN;
	}
	const values = expr.args.map(arg => evaluate(arg, scope));
	const [a, b] = values;
	switch (expr.op) {
		case "Add":
			return values.reduce((sum, value) => sum + value, 0);
		case "Multiply":
			return values.reduce((product, value) => product * value, 1);
		case "Divide":
			return values.length === 2 ? a / b : NaN;
		case "Power":
			return values.length === 2 ? power(a, b) : NaN;
		case "Root":
			return values.length === 2 ? root(a, b) : NaN;
		case "Log":
			return values.length === 1 ? Math.log10(a) : values.length === 2 ? Math.log(a) / Math.log(b) : NaN;
		case "Max":
			return values.length ? Math.max(...values) : NaN;
		case "Min":
			return values.length ? Math.min(...values) : NaN;
		case "Mod":
			return values.length === 2 ? ((a % b) + b) % b : NaN;
	}
	const unary = Object.hasOwn(UNARY, expr.op) ? UNARY[expr.op] : undefined;
	return unary && values.length === 1 ? unary(a) : NaN;
}

/** The names of the variables in an expression, without constants such as π and e. */
export function variablesOf(expr: Expr, found = new Set<string>()): Set<string> {
	switch (expr.type) {
		case "symbol":
			if (!Object.hasOwn(CONSTANTS, expr.name)) found.add(expr.name);
			break;
		case "apply":
			expr.args.forEach(arg => variablesOf(arg, found));
			break;
		case "quantity":
			variablesOf(expr.value, found);
			break;
		case "list":
			expr.items.forEach(item => variablesOf(item, found));
			break;
		case "relation":
			variablesOf(expr.left, found);
			variablesOf(expr.right, found);
			break;
	}
	return found;
}

/** A function of `x` (and of named parameters) for plotting; NaN where it is undefined or cannot be parsed. */
export function functionOf(text: string, variable = "x"): ((x: number, parameters?: Record<string, number>) => number) | undefined {
	const expr = tryParseMath(text);
	if (!expr) return undefined;
	// `y = 2x + 1` and `f(x) = 2x + 1` plot their right side.
	const body = expr.type === "relation" && expr.op === "Equal" ? expr.right : expr;
	if (body.type === "list" || body.type === "relation") return undefined;
	return (x, parameters = {}) => evaluate(body, { ...parameters, [variable]: x });
}

