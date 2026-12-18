import { parseNumber, withinTolerance } from "./numbers";
import { Random } from "./random";

/** Whitespace or semicolons separate numbers, so decimal commas work in both locales. */
export function numberList(text: string) {
	const list = text.trim().split(/[\s;]+/).map(parseNumber);
	return list.every((x): x is number => x !== undefined && Math.abs(x) <= 1e12) ? list : [];
}

export function acceptsNumber(text: string, value: number, tolerance: number) {
	const percent = text.trim().endsWith("%");
	const n = parseNumber(percent ? text.trim().slice(0, -1) : text);
	return n !== undefined && withinTolerance(percent ? n / 100 : n, value, tolerance);
}

export interface Outcome {
	/** Ordered sequence of zero-based face indices. */
	path: number[];
	branches: number[];
	probability: number;
	value: number;
}

export type Statistic = "sum" | "product" | "occurrences";

/** Collapse indistinguishable balls into a single branch, carrying their multiplicity into the probability. */
export function outcomes(weights: number[], draws: number, replace: boolean, statistic: Statistic, face: number) {
	const total = weights.reduce((sum, n) => sum + n, 0);
	if (!Number.isInteger(draws) || draws < 1 || draws > 8 || (!replace && draws > total)
		|| !weights.length || weights.length > 32 || weights.some(n => !Number.isInteger(n) || n < 1 || n > 10000)) return [];
	const results: Outcome[] = [];
	const remaining = [...weights];
	function visit(path: number[], branches: number[], probability: number, value: number) {
		if (path.length === draws) {
			results.push({ path, branches, probability, value });
			return;
		}
		for (const [i, count] of remaining.entries()) {
			if (!count || results.length > 400) continue;
			const conditional = count / (replace ? total : total - path.length);
			const next = statistic === "product" ? value * (i + 1)
				: value + (statistic === "occurrences" ? Number(i === face) : i + 1);
			if (!replace) remaining[i]--;
			visit([...path, i], [...branches, conditional], probability * conditional, next);
			if (!replace) remaining[i]++;
		}
	}
	visit([], [], 1, statistic === "product" ? 1 : 0);
	return results.length > 400 ? [] : results;
}

export function sampleOutcome(space: Outcome[], random: Random) {
	let draw = random.next();
	for (const outcome of space) {
		draw -= outcome.probability;
		if (draw < 0) return outcome;
	}
	return space[space.length - 1];
}

export function distribution(space: Outcome[]) {
	const probabilities = new Map<number, number>();
	for (const { value, probability } of space) probabilities.set(value, (probabilities.get(value) ?? 0) + probability);
	return [...probabilities].sort(([a], [b]) => a - b);
}

export function frequencies(data: number[]) {
	const counts = new Map<number, number>();
	for (const value of data) counts.set(value, (counts.get(value) ?? 0) + 1);
	return [...counts].sort(([a], [b]) => a - b);
}

/** Equal-width bins, left-closed with the maximum included in the final bin. */
export function histogram(data: number[], bins: number) {
	const low = Math.min(...data);
	const high = Math.max(...data);
	const count = high === low ? 1 : Math.max(1, Math.min(20, Math.round(bins) || 5));
	const width = (high - low) / count || 1;
	const rows = Array.from({ length: count }, (_, i) => ({ low: low + width * i,
		high: i === count - 1 ? high : low + width * (i + 1), count: 0 }));
	for (const x of data) rows[Math.min(count - 1, Math.floor((x - low) / width))].count++;
	return rows;
}

/** Population variance and quartiles interpolated at the fractional rank (n − 1) p. */
export function describe(data: number[]) {
	const sorted = [...data].sort((a, b) => a - b);
	const quantile = (p: number) => {
		const index = p * (sorted.length - 1);
		const lower = sorted[Math.floor(index)];
		return lower + (sorted[Math.ceil(index)] - lower) * (index % 1);
	};
	const mean = data.reduce((a, b) => a + b, 0) / data.length;
	const variance = data.reduce((s, x) => s + (x - mean) ** 2, 0) / data.length;
	const counts = frequencies(data);
	const peak = Math.max(...counts.map(([, count]) => count));
	const modes = counts.filter(([, count]) => count === peak).map(([value]) => value);
	return {
		min: sorted[0], q1: quantile(.25), median: quantile(.5), q3: quantile(.75), max: sorted[sorted.length - 1],
		mean, range: sorted[sorted.length - 1] - sorted[0], variance, deviation: Math.sqrt(variance), modes,
	};
}
