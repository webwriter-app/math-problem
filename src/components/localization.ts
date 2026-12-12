import type { msg } from "@lit/localize";
import { runtimeMsg } from "@lit/localize/internal/runtime-msg.js";
import { LitElementWw, resolveDeclarations } from "@webwriter/lit";
import { localizer, type LocalizeOptions } from "@webwriter/lit/localize";
import { widgetOptionType } from "@webwriter/widget/widget-options";
import { Permissions } from "@webwriter/lit/permissions";
import type { PropertyValues } from "lit";
import { templates as de } from "../../localization/generated/de";
import { sourceLocale, targetLocales } from "../../localization/generated/locale-codes";

/** The languages of one widget instance: it follows the `lang` of the element or of its ancestors. */
const localizeOptions: LocalizeOptions = {
	sourceLocale,
	targetLocales,
	load: locale => import(`../../localization/generated/${locale}.ts`),
	drawer: true,
};

const translations = new Map<string, object>(Object.entries({ de }));

/** Messages in a language without a widget, such as the names of the task types in another package's menu. */
export function messageFor(locale = ""): typeof msg {
	const tag = locale.toLowerCase();
	const templates = translations.get(tag) ?? translations.get(tag.split("-")[0]);
	return runtimeMsg.bind(null, templates as never) as typeof msg;
}

/** The base of every element of the package: localized messages and the edit mode. */
export class MathElement extends LitElementWw {
	localize = localizer(this, localizeOptions);
	#permissions = new Permissions(this);

	/** True in edit mode. The widget renders again when the mode changes. */
	protected get editing() {
		return this.#permissions.editing;
	}

	protected get msg() {
		return this.localize.msg;
	}

	/** The language of the widget, for number formats. */
	protected get locale() {
		return this.localize.getLocale() || "en";
	}

	/** The static declarations of this class as the editor reads them, without the entries that do not apply at the moment. */
	protected declarationsWithout(kind: "options" | "actions", omitted: string[], declared: object | undefined = (this.constructor as typeof LitElementWw)[kind]) {
		const resolved: Record<string, object> = resolveDeclarations(this, declared as never) ?? {};
		const entries = Object.entries(resolved).filter(([name]) => !omitted.includes(name));
		if (kind === "options") {
			// Switches go last, as in @webwriter/tasks.
			const order = (declaration: object) => Number("type" in declaration && widgetOptionType(declaration.type as never) === "boolean");
			entries.sort(([, a], [, b]) => order(a) - order(b));
		}
		return Object.fromEntries(entries);
	}

	protected updated(changed: PropertyValues) {
		super.updated(changed);
		if (changed.has("editable")) this.refreshDrawer();
	}

	protected refreshDrawer() {
		this.dispatchEvent(new Event("optionschange", { bubbles: true }));
	}

	/** Puts the caret into authored content, after the editor has handled the click on the control that added it. */
	protected placeCaret(node: Node) {
		setTimeout(() => {
			if (!node.isConnected || !this.contains(node)) return;
			const active = this.shadowRoot?.activeElement;
			if (active instanceof HTMLElement) active.blur();
			this.ownerDocument.getSelection()?.collapse(node, 0);
		});
	}
}
