/**
 * Attribute values: JSON attributes that never throw on bad input, and solutions that may be decrypted JSON
 * values or plain text.
 */
import type { ComplexAttributeConverter } from "lit";

/** Parses JSON; undefined for anything that is not valid JSON. */
export function parseJson(text: string | null | undefined): unknown {
	if (text === null || text === undefined || !text.trim()) return undefined;
	try {
		return JSON.parse(text) as unknown;
	} catch {
		return undefined;
	}
}

/** A Lit converter for a JSON attribute: invalid JSON reads as undefined instead of throwing. */
export const jsonConverter: ComplexAttributeConverter<unknown> = {
	fromAttribute: value => parseJson(value),
	toAttribute: value => (value === undefined || value === null ? null : JSON.stringify(value)),
};

/** A solution as text: a decrypted string, a number, or JSON of anything else. */
export function solutionText(value: unknown): string {
	if (value === null || value === undefined) return "";
	if (typeof value === "string") return value;
	if (typeof value === "number" || typeof value === "boolean") return String(value);
	return JSON.stringify(value);
}

/** A solution that is JSON: decrypted JSON values as they are, text parsed as JSON. */
export function solutionJson(value: unknown): unknown {
	return typeof value === "string" ? parseJson(value) ?? (value.trim() ? value : undefined) : value ?? undefined;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function finite(value: unknown, fallback: number): number {
	const number = typeof value === "string" && value.trim() ? Number(value) : value;
	return typeof number === "number" && Number.isFinite(number) ? number : fallback;
}

/** Point lists as authored: `[{"x": 1, "y": 2, "label": "A"}]`, also `[[1, 2]]`. */
export function pointsOf(value: unknown): { x: number; y: number; label?: string }[] {
	if (!Array.isArray(value)) return [];
	return value.flatMap(item => {
		if (Array.isArray(item) && item.length >= 2) {
			const [x, y, label] = item;
			return Number.isFinite(Number(x)) && Number.isFinite(Number(y)) ? [{ x: Number(x), y: Number(y), ...(typeof label === "string" ? { label } : {}) }] : [];
		}
		if (isRecord(item) && Number.isFinite(Number(item.x)) && Number.isFinite(Number(item.y))) {
			return [{ x: Number(item.x), y: Number(item.y), ...(typeof item.label === "string" ? { label: item.label } : {}) }];
		}
		return [];
	});
}
