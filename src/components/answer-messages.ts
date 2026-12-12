import type { MsgFn } from "@lit/localize";
import type { FormulaVerdict } from "../model/check";

/** Why an answer is wrong, as learners read it; undefined where the result says enough. */
export function reasonMessage(msg: MsgFn, reason: FormulaVerdict["reason"]): string | undefined {
	switch (reason) {
		case "syntax":
			return msg("The answer is not a complete formula.");
		case "unit-missing":
			return msg("The unit is missing.");
		case "unit-unknown":
			return msg("The unit is not known.");
		case "unit-wrong":
			return msg("The unit does not fit.");
		case "form":
			return msg("The answer has a different form, such as an equation instead of a value.");
		case "solution":
			return msg("This task has no valid solution yet.");
		case "not-ready":
			return msg("The formula checker is still loading.");
		default:
			return undefined;
	}
}

/** Whether a locale writes decimals with a comma, as German does. */
export function usesDecimalComma(locale: string): boolean {
	try {
		return new Intl.NumberFormat(locale || "en").format(1.5).includes(",");
	} catch {
		return false;
	}
}
