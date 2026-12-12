/**
 * Function graphs: sampling, the key features of a graph (zeros, y-intercept, extrema) and how a learner's
 * line, parabola or sketch compares with the graph of the solution.
 */

export type Point = { x: number; y: number };
export type Fn = (x: number) => number;
export type Feature = "zeros" | "y-intercept" | "extrema" | "monotonicity";
export const FEATURES: Feature[] = ["zeros", "y-intercept", "extrema", "monotonicity"];

export type Features = {
	zeros: number[];
	yIntercept: number | undefined;
	extrema: (Point & { kind: "min" | "max" })[];
	/** The direction between consecutive extrema, from left to right: 1 rising, -1 falling. */
	monotonicity: number[];
};

/** `count + 1` evenly spaced samples of `fn` from `xMin` to `xMax`; NaN where it is undefined. */
export function sample(fn: Fn, xMin: number, xMax: number, count = 400): Point[] {
	const points: Point[] = [];
	for (let i = 0; i <= count; i++) {
		const x = xMin + ((xMax - xMin) * i) / count;
		points.push({ x, y: fn(x) });
	}
	return points;
}

/** The features of a sampled graph. `prominence` ignores extrema that rise or fall less than it. */
export function featuresOf(points: Point[], prominence = 0): Features {
	const defined = points.filter(point => Number.isFinite(point.y));
	const zeros: number[] = [];
	for (let i = 1; i < defined.length; i++) {
		const a = defined[i - 1];
		const b = defined[i];
		if (a.y === 0 && (i === 1 || defined[i - 2].y !== 0)) zeros.push(a.x);
		else if (a.y * b.y < 0) zeros.push(a.x + ((b.x - a.x) * a.y) / (a.y - b.y));
	}
	const last = defined.at(-1);
	if (last && last.y === 0 && !zeros.includes(last.x)) zeros.push(last.x);

	let yIntercept: number | undefined;
	for (let i = 1; i < defined.length; i++) {
		const a = defined[i - 1];
		const b = defined[i];
		if (a.x <= 0 && b.x >= 0) {
			yIntercept = a.x === b.x ? a.y : a.y + ((b.y - a.y) * (0 - a.x)) / (b.x - a.x);
			break;
		}
	}

	// Extrema: turning points of the graph, each rising or falling more than `prominence` from the last one.
	const extrema: Features["extrema"] = [];
	let trend = 0;
	let high = defined[0];
	let low = defined[0];
	let pivot = defined[0];
	for (const point of defined.slice(1)) {
		if (trend === 0) {
			if (point.y > high.y) high = point;
			if (point.y < low.y) low = point;
			if (high.y - low.y > prominence) {
				trend = high.x > low.x ? 1 : -1;
				const earlier = trend === 1 ? low : high;
				if (earlier !== defined[0]) extrema.push({ ...earlier, kind: trend === 1 ? "min" : "max" });
				pivot = trend === 1 ? high : low;
			}
		} else if (trend === 1) {
			if (point.y >= pivot.y) pivot = point;
			else if (pivot.y - point.y > prominence) {
				extrema.push({ ...pivot, kind: "max" });
				trend = -1;
				pivot = point;
			}
		} else if (point.y <= pivot.y) pivot = point;
		else if (point.y - pivot.y > prominence) {
			extrema.push({ ...pivot, kind: "min" });
			trend = 1;
			pivot = point;
		}
	}
	const monotonicity: number[] = [];
	if (defined.length > 1) {
		const first = extrema[0] ? (extrema[0].kind === "max" ? 1 : -1) : trend;
		if (first !== 0) monotonicity.push(first);
		for (const extremum of extrema) monotonicity.push(extremum.kind === "max" ? -1 : 1);
	}
	return { zeros, yIntercept, extrema, monotonicity };
}

/** Turns a freehand stroke into a graph over x: one averaged y per column of width `step`, then smoothed. */
export function strokeToGraph(stroke: Point[], step: number): Point[] {
	const columns = new Map<number, { sum: number; count: number }>();
	for (const point of stroke) {
		if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) continue;
		const column = Math.round(point.x / step);
		const entry = columns.get(column) ?? { sum: 0, count: 0 };
		entry.sum += point.y;
		entry.count++;
		columns.set(column, entry);
	}
	const keys = [...columns.keys()].sort((a, b) => a - b);
	if (!keys.length) return [];
	// Fill the gaps of a fast stroke by linear interpolation.
	const raw: Point[] = [];
	for (let i = 0; i < keys.length; i++) {
		const key = keys[i];
		const entry = columns.get(key)!;
		raw.push({ x: key * step, y: entry.sum / entry.count });
		const next = keys[i + 1];
		if (next !== undefined && next - key > 1) {
			const end = columns.get(next)!;
			for (let k = key + 1; k < next; k++) {
				const t = (k - key) / (next - key);
				raw.push({ x: k * step, y: (1 - t) * (entry.sum / entry.count) + t * (end.sum / end.count) });
			}
		}
	}
	return raw.map((point, index) => {
		const window = raw.slice(Math.max(0, index - 2), index + 3);
		return { x: point.x, y: window.reduce((sum, p) => sum + p.y, 0) / window.length };
	});
}

export type FeatureResult = { feature: Feature; correct: boolean };

/** Compares the features of a sketch with those of the solution graph, within `tolerance` in axis units. */
export function compareFeatures(sketch: Features, solution: Features, features: Feature[], tolerance: number): FeatureResult[] {
	const near = (a: number, b: number) => Math.abs(a - b) <= tolerance;
	return features.map(feature => {
		switch (feature) {
			case "zeros":
				return { feature, correct: sketch.zeros.length === solution.zeros.length && solution.zeros.every((zero, i) => near(zero, sketch.zeros[i])) };
			case "y-intercept":
				return { feature, correct: solution.yIntercept === undefined || (sketch.yIntercept !== undefined && near(sketch.yIntercept, solution.yIntercept)) };
			case "extrema":
				return {
					feature,
					correct: sketch.extrema.length === solution.extrema.length
						&& solution.extrema.every((extremum, i) => sketch.extrema[i].kind === extremum.kind && near(extremum.x, sketch.extrema[i].x) && near(extremum.y, sketch.extrema[i].y)),
				};
			case "monotonicity":
				return { feature, correct: sketch.monotonicity.length === solution.monotonicity.length && solution.monotonicity.every((value, i) => sketch.monotonicity[i] === value) };
		}
	});
}

/** The share of the x-range `[xMin, xMax]` that a sketch covers. */
export function coverage(graph: Point[], xMin: number, xMax: number): number {
	if (graph.length < 2) return 0;
	const low = Math.max(xMin, graph[0].x);
	const high = Math.min(xMax, graph.at(-1)!.x);
	return Math.max(0, high - low) / (xMax - xMin);
}

/** The line through two points as a function, or undefined for a vertical line. */
export function lineThrough(a: Point, b: Point): Fn | undefined {
	if (Math.abs(b.x - a.x) < 1e-12) return undefined;
	const slope = (b.y - a.y) / (b.x - a.x);
	return x => a.y + slope * (x - a.x);
}

/** The parabola with vertex `vertex` through `point`, or undefined if the point is above or below the vertex. */
export function parabolaThrough(vertex: Point, point: Point): Fn | undefined {
	if (Math.abs(point.x - vertex.x) < 1e-12) return undefined;
	const a = (point.y - vertex.y) / (point.x - vertex.x) ** 2;
	return x => a * (x - vertex.x) ** 2 + vertex.y;
}

/** Whether two functions agree within `tolerance` at sample points across `[xMin, xMax]` where `solution` is defined. */
export function sameGraph(answer: Fn, solution: Fn, xMin: number, xMax: number, tolerance: number): boolean {
	let compared = 0;
	for (const { x, y } of sample(solution, xMin, xMax, 40)) {
		if (!Number.isFinite(y)) continue;
		compared++;
		if (!(Math.abs(answer(x) - y) <= tolerance)) return false;
	}
	return compared > 0;
}
