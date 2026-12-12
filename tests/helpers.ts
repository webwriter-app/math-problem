import { assert } from "chai";

// The widgets are loosely typed here: the tests read their shadow DOM and properties by name.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Any = any;

const mounted: HTMLElement[] = [];

export const wait = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

export const frame = (count = 1) => new Promise<void>(resolve => {
	const step = () => (--count <= 0 ? resolve() : requestAnimationFrame(step));
	requestAnimationFrame(step);
});

export async function until<T>(fn: () => T, message: string, timeout = 8000): Promise<NonNullable<T>> {
	const end = performance.now() + timeout;
	for (;;) {
		const value = fn();
		if (value) return value as NonNullable<T>;
		if (performance.now() > end) throw new Error("timeout: " + message);
		await wait(20);
	}
}

export function mount(html: string): HTMLElement {
	const host = document.body.appendChild(document.createElement("div"));
	host.setHTMLUnsafe(html);
	mounted.push(host);
	return host;
}

/** Removes everything `mount` added and leaves edit mode. */
export function unmount() {
	document.designMode = "off";
	while (mounted.length) mounted.pop()!.remove();
}

export async function done(el: Element) {
	await customElements.whenDefined(el.localName);
	await (el as Any).updateComplete;
	await frame(2);
}

/** Edit mode as the editor makes it: contenteditable on the widget, designMode on the document. */
export function editMode(el: Element) {
	el.setAttribute("contenteditable", "");
	document.designMode = "on";
}

/** Types into a formula field of a widget's shadow tree, as its value-change event reports it. */
export function typeFormula(field: Element, value: string) {
	(field as Any).value = value;
	field.dispatchEvent(new CustomEvent("value-change", { detail: value }));
}

/** Types into a text field. */
export function typeText(input: HTMLInputElement, value: string) {
	input.value = value;
	input.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
}

export function key(target: Element, name: string, times = 1) {
	for (let i = 0; i < times; i++) target.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true, composed: true, cancelable: true }));
}

export { assert };
