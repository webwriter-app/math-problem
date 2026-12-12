/**
 * Numbers as learners type them and as the widgets show them. A typed number may use a decimal point or a
 * decimal comma (`2.5`, `2,5`), be a fraction (`3/4`, `-3/4`) or a mixed number (`1 1/2`).
 */
export function parseNumber(text: string): number | undefined {
	const value = text.trim().replace(/\s+/g, " ").replace(/[−–]/g, "-").replace(/⁄/g, "/");
	if (!value) return undefined;
	const mixed = /^([+-]?)(\d+) (\d+)\/(\d+)$/.exec(value);
	if (mixed) {
		const [, sign, whole, numerator, denominator] = mixed;
		const result = Number(whole) + Number(numerator) / Number(denominator);
		return Number(denominator) === 0 ? undefined : sign === "-" ? -result : result;
	}
	const fraction = /^([+-]?\d+(?:[.,]\d+)?)\/([+-]?\d+(?:[.,]\d+)?)$/.exec(value);
	if (fraction) {
		const numerator = decimal(fraction[1]);
		const denominator = decimal(fraction[2]);
		return numerator === undefined || !denominator ? undefined : numerator / denominator;
	}
	return decimal(value);
}

function decimal(text: string): number | undefined {
	// A comma is a decimal comma unless it groups thousands together with a point (1,234.5).
	let value = text.replace(/ /g, "");
	if (/^[+-]?\d{1,3}(,\d{3})+\.\d+$/.test(value)) value = value.replace(/,/g, "");
	else if (/^[+-]?\d{1,3}(\.\d{3})+,\d+$/.test(value)) value = value.replace(/\./g, "").replace(",", ".");
	else value = value.replace(",", ".");
	if (!/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(value)) return undefined;
	const result = Number(value);
	return Number.isFinite(result) ? result : undefined;
}

/** A number for display in `locale`: up to `digits` decimals, without trailing zeros. */
export function formatNumber(value: number, locale = "en", digits = 6): string {
	if (!Number.isFinite(value)) return String(value);
	return new Intl.NumberFormat(locale || "en", { maximumFractionDigits: digits, useGrouping: false }).format(value);
}

function gcd(a: number, b: number): number {
	a = Math.abs(a);
	b = Math.abs(b);
	while (b) [a, b] = [b, a % b];
	return a || 1;
}

/** The closest fraction with a denominator up to `maxDenominator`, such as `[3, 4]` for 0.75. */
export function toFraction(value: number, maxDenominator = 100): [number, number] {
	let best: [number, number] = [Math.round(value), 1];
	let error = Math.abs(value - best[0]);
	for (let denominator = 2; denominator <= maxDenominator && error > 1e-9; denominator++) {
		const numerator = Math.round(value * denominator);
		const candidate = Math.abs(value - numerator / denominator);
		if (candidate < error - 1e-12) {
			best = [numerator, denominator];
			error = candidate;
		}
	}
	const divisor = gcd(best[0], best[1]);
	return [best[0] / divisor, best[1] / divisor];
}

/** A fraction label, such as `3/4`, `-1/2` or `2`. */
export function formatFraction(value: number, locale = "en"): string {
	const [numerator, denominator] = toFraction(value);
	if (Math.abs(numerator / denominator - value) > 1e-6) return formatNumber(value, locale);
	return denominator === 1 ? formatNumber(numerator, locale) : `${numerator}/${denominator}`;
}

/** Whether `a` and `b` agree within an absolute or relative tolerance (a percentage of `b`). */
export function withinTolerance(a: number, b: number, tolerance = 0, mode: "absolute" | "relative" = "absolute"): boolean {
	if (!Number.isFinite(a) || !Number.isFinite(b)) return a === b;
	const allowed = Math.max(
		mode === "relative" ? (Math.abs(b) * Math.max(0, tolerance)) / 100 : Math.max(0, tolerance),
		1e-9 * Math.max(1, Math.abs(b)),
	);
	return Math.abs(a - b) <= allowed;
}

/** Rounds `value` to the nearest multiple of `step` (no rounding for a step of 0 or less). */
export function snap(value: number, step: number): number {
	if (!(step > 0)) return value;
	const snapped = Math.round(value / step) * step;
	// Remove floating-point noise such as 0.30000000000000004.
	return Number(snapped.toPrecision(12));
}
