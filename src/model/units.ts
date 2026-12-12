/**
 * Units of measurement for formula answers: a small parser for unit expressions such as `m/s`, `km/h`,
 * `kg*m/s^2`, `cm²` or `J/(kg*K)`, and conversion between units of the same dimension.
 */

/** Exponents of the SI base dimensions: length, mass, time, current, temperature, amount, luminous intensity. */
type Dimension = [number, number, number, number, number, number, number];

export type Unit = {
	/** The factor to the SI base unit, such as 1000 for `km`. */
	factor: number;
	dimension: Dimension;
	/** An offset to the SI base unit, only for a single temperature unit such as `°C`. */
	offset?: number;
};

const D = (l = 0, m = 0, t = 0, i = 0, k = 0, n = 0, j = 0): Dimension => [l, m, t, i, k, n, j];

const BASE: Record<string, Unit> = {
	m: { factor: 1, dimension: D(1) },
	g: { factor: 1e-3, dimension: D(0, 1) },
	s: { factor: 1, dimension: D(0, 0, 1) },
	A: { factor: 1, dimension: D(0, 0, 0, 1) },
	K: { factor: 1, dimension: D(0, 0, 0, 0, 1) },
	mol: { factor: 1, dimension: D(0, 0, 0, 0, 0, 1) },
	cd: { factor: 1, dimension: D(0, 0, 0, 0, 0, 0, 1) },
	N: { factor: 1, dimension: D(1, 1, -2) },
	J: { factor: 1, dimension: D(2, 1, -2) },
	W: { factor: 1, dimension: D(2, 1, -3) },
	Pa: { factor: 1, dimension: D(-1, 1, -2) },
	Hz: { factor: 1, dimension: D(0, 0, -1) },
	C: { factor: 1, dimension: D(0, 0, 1, 1) },
	V: { factor: 1, dimension: D(2, 1, -3, -1) },
	Ω: { factor: 1, dimension: D(2, 1, -3, -2) },
	ohm: { factor: 1, dimension: D(2, 1, -3, -2) },
	F: { factor: 1, dimension: D(-2, -1, 4, 2) },
	T: { factor: 1, dimension: D(0, 1, -2, -1) },
	Wb: { factor: 1, dimension: D(2, 1, -2, -1) },
	H: { factor: 1, dimension: D(2, 1, -2, -2) },
	S: { factor: 1, dimension: D(-2, -1, 3, 2) },
	l: { factor: 1e-3, dimension: D(3) },
	L: { factor: 1e-3, dimension: D(3) },
	bar: { factor: 1e5, dimension: D(-1, 1, -2) },
	eV: { factor: 1.602176634e-19, dimension: D(2, 1, -2) },
	rad: { factor: 1, dimension: D() },
	sr: { factor: 1, dimension: D() },
};

/** Units that take no prefix. */
const PLAIN: Record<string, Unit> = {
	min: { factor: 60, dimension: D(0, 0, 1) },
	h: { factor: 3600, dimension: D(0, 0, 1) },
	d: { factor: 86400, dimension: D(0, 0, 1) },
	a: { factor: 31557600, dimension: D(0, 0, 1) },
	t: { factor: 1000, dimension: D(0, 1) },
	ha: { factor: 1e4, dimension: D(2) },
	"%": { factor: 0.01, dimension: D() },
	"‰": { factor: 0.001, dimension: D() },
	"°": { factor: Math.PI / 180, dimension: D() },
	deg: { factor: Math.PI / 180, dimension: D() },
	"°C": { factor: 1, offset: 273.15, dimension: D(0, 0, 0, 0, 1) },
	"℃": { factor: 1, offset: 273.15, dimension: D(0, 0, 0, 0, 1) },
	"°F": { factor: 5 / 9, offset: 459.67 * (5 / 9), dimension: D(0, 0, 0, 0, 1) },
	kWh: { factor: 3.6e6, dimension: D(2, 1, -2) },
	cal: { factor: 4.184, dimension: D(2, 1, -2) },
	kcal: { factor: 4184, dimension: D(2, 1, -2) },
	in: { factor: 0.0254, dimension: D(1) },
	ft: { factor: 0.3048, dimension: D(1) },
	yd: { factor: 0.9144, dimension: D(1) },
	mi: { factor: 1609.344, dimension: D(1) },
	lb: { factor: 0.45359237, dimension: D(0, 1) },
	oz: { factor: 0.028349523125, dimension: D(0, 1) },
	mph: { factor: 0.44704, dimension: D(1, 0, -1) },
	atm: { factor: 101325, dimension: D(-1, 1, -2) },
};

const PREFIXES: Record<string, number> = {
	Y: 1e24, Z: 1e21, E: 1e18, P: 1e15, T: 1e12, G: 1e9, M: 1e6, k: 1e3, h: 1e2, da: 10,
	d: 1e-1, c: 1e-2, m: 1e-3, µ: 1e-6, μ: 1e-6, u: 1e-6, n: 1e-9, p: 1e-12, f: 1e-15,
};

const SUPERSCRIPTS: Record<string, string> = { "⁰": "0", "¹": "1", "²": "2", "³": "3", "⁴": "4", "⁵": "5", "⁶": "6", "⁷": "7", "⁸": "8", "⁹": "9", "⁻": "-" };

function atom(name: string): Unit | undefined {
	if (Object.hasOwn(PLAIN, name)) return PLAIN[name];
	if (Object.hasOwn(BASE, name)) return BASE[name];
	for (const prefix of ["da", ...Object.keys(PREFIXES)]) {
		if (name.length > prefix.length && name.startsWith(prefix)) {
			const base = name.slice(prefix.length);
			if (Object.hasOwn(BASE, base)) return { factor: PREFIXES[prefix] * BASE[base].factor, dimension: BASE[base].dimension };
		}
	}
	return undefined;
}

function multiply(a: Unit, b: Unit, power = 1): Unit {
	return {
		factor: a.factor * b.factor ** power,
		dimension: a.dimension.map((value, index) => value + b.dimension[index] * power) as Dimension,
	};
}

const ONE: Unit = { factor: 1, dimension: D() };

/** Parses a unit expression; undefined if it is not one. An empty text is the unit 1. */
export function parseUnit(text: string): Unit | undefined {
	const source = text
		.trim()
		.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]+/g, digits => "^" + [...digits].map(digit => SUPERSCRIPTS[digit]).join(""))
		.replace(/\*\*/g, "^")
		.replace(/[·⋅×]/g, "*")
		.replace(/\\,|\\;|~/g, " ");
	if (!source) return ONE;
	const single = atom(source);
	if (single) return single;
	let position = 0;
	const peek = () => source[position];
	const spaces = () => { while (peek() === " ") position++; };

	function factor(): Unit | undefined {
		spaces();
		let unit: Unit | undefined;
		if (peek() === "(") {
			position++;
			unit = product();
			spaces();
			if (peek() !== ")") return undefined;
			position++;
		} else {
			const match = /^(°[CF]|[A-Za-zµμΩ%‰°℃]+)/.exec(source.slice(position));
			if (!match) return undefined;
			position += match[0].length;
			unit = atom(match[0]);
		}
		if (!unit || unit.offset !== undefined) return unit?.offset !== undefined ? undefined : unit;
		spaces();
		if (peek() === "^") {
			position++;
			const exponent = /^\{?(-?\d+)\}?/.exec(source.slice(position));
			if (!exponent) return undefined;
			position += exponent[0].length;
			return multiply(ONE, unit, Number(exponent[1]));
		}
		return unit;
	}

	function product(): Unit | undefined {
		let unit = factor();
		if (!unit) return undefined;
		for (;;) {
			spaces();
			const operator = peek();
			if (operator === undefined || operator === ")") return unit;
			if (operator === "*" || operator === "/") position++;
			const next = factor();
			if (!next) return undefined;
			unit = multiply(unit, next, operator === "/" ? -1 : 1);
		}
	}

	const result = product();
	spaces();
	return result && position === source.length ? result : undefined;
}

export function sameDimension(a: Unit, b: Unit): boolean {
	return a.dimension.every((value, index) => value === b.dimension[index]);
}

/** Converts `value` from unit `from` to unit `to`; undefined if their dimensions differ. */
export function convert(value: number, from: Unit, to: Unit): number | undefined {
	if (!sameDimension(from, to)) return undefined;
	const base = value * from.factor + (from.offset ?? 0);
	return (base - (to.offset ?? 0)) / to.factor;
}

/** Whether two units are the same unit (not only the same dimension), such as `km/h` and `km*h^-1`. */
export function sameUnit(a: Unit, b: Unit): boolean {
	return sameDimension(a, b) && Math.abs(a.factor - b.factor) <= 1e-12 * Math.max(a.factor, b.factor) && (a.offset ?? 0) === (b.offset ?? 0);
}
