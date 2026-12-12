/** A seeded pseudo-random generator (mulberry32): the same seed always gives the same sequence. */
export class Random {
	#state: number;

	constructor(seed: number) {
		// Any finite number is a valid seed; fold it into 32 bits.
		this.#state = (Math.trunc(Number.isFinite(seed) ? seed : 0) ^ 0x9e3779b9) >>> 0;
	}

	/** A number in [0, 1). */
	next(): number {
		this.#state = (this.#state + 0x6d2b79f5) >>> 0;
		let t = this.#state;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	}

	/** An integer from `min` to `max`, both included. */
	int(min: number, max: number): number {
		const low = Math.ceil(Math.min(min, max));
		const high = Math.floor(Math.max(min, max));
		return low + Math.floor(this.next() * (high - low + 1));
	}

	/** A number in [min, max). */
	real(min: number, max: number): number {
		return min + this.next() * (max - min);
	}

	pick<T>(items: readonly T[]): T {
		return items[Math.floor(this.next() * items.length)];
	}
}

/** A seed for a new widget: a positive integer below 1,000,000. */
export function newSeed(): number {
	const bytes = new Uint32Array(1);
	globalThis.crypto?.getRandomValues?.(bytes);
	return (bytes[0] || Math.floor(Math.random() * 2 ** 32)) % 999999 + 1;
}
