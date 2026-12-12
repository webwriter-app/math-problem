/**
 * MathLive, loaded when the first formula field renders. Its settings keep it inside the widgets: no fonts or
 * sounds from a URL, no virtual keyboard, menu or popovers that it would add to the document body. The KaTeX
 * fonts come from the bundle and load with MathLive.
 */
import type { Font } from "./mathlive-fonts";

type MathLiveModule = typeof import("mathlive");
export type MathfieldElement = InstanceType<MathLiveModule["MathfieldElement"]>;

/** The bytes of a data URL, without fetching it (a content security policy may forbid `data:` fonts). */
function bytesOf(dataUrl: string): ArrayBuffer {
	const binary = atob(dataUrl.slice(dataUrl.indexOf(",") + 1));
	const bytes = new Uint8Array(binary.length);
	for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
	return bytes.buffer;
}

let fontsAdded = false;

/** Adds the KaTeX fonts to the document once; fonts that a shadow tree uses have to be in the document. */
function addFonts(document: Document, FONTS: Font[]) {
	if (fontsAdded || !("fonts" in document)) return;
	fontsAdded = true;
	const present = new Set(Array.from(document.fonts, font => `${font.family}|${font.style}|${font.weight}`));
	for (const [family, url, descriptors] of FONTS) {
		const key = `${family}|${descriptors?.style ?? "normal"}|${descriptors?.weight === "bold" ? "700" : "400"}`;
		if (present.has(key)) continue;
		try {
			const face = new FontFace(family, bytesOf(url), { display: "swap", ...descriptors });
			document.fonts.add(face);
		} catch {
			// A missing font makes formulas look plainer, but they still work.
		}
	}
}

let module: MathLiveModule | undefined;
let loading: Promise<MathLiveModule> | undefined;
let FieldClass: CustomElementConstructor | undefined;

/** Loads MathLive once and configures it. */
export function loadMathLive(document: Document = globalThis.document): Promise<MathLiveModule> {
	loading ??= Promise.all([import("mathlive"), import("./mathlive-fonts")]).then(([loaded, { FONTS }]) => {
		const { MathfieldElement } = loaded;
		MathfieldElement.fontsDirectory = null;
		MathfieldElement.soundsDirectory = null;
		MathfieldElement.keypressSound = null;
		MathfieldElement.plonkSound = null;
		addFonts(document, FONTS);
		// A class of its own, so that the scoped registries of the widgets can define it.
		FieldClass = class extends MathfieldElement {};
		module = loaded;
		return loaded;
	}).catch(error => {
		loading = undefined;
		throw error;
	});
	return loading;
}

/** The loaded module, if MathLive has loaded. */
export function mathLive(): MathLiveModule | undefined {
	return module;
}

/** The formula field class for a scoped registry, once MathLive has loaded. */
export function mathfieldClass(): CustomElementConstructor | undefined {
	return FieldClass;
}

const MATHML = "http://www.w3.org/1998/Math/MathML";

const ELEMENTS = new Set([
	"math", "mi", "mn", "mo", "ms", "mtext", "mspace", "mrow", "mfrac", "msqrt", "mroot", "mstyle", "merror", "mpadded",
	"mphantom", "msub", "msup", "msubsup", "munder", "mover", "munderover", "mmultiscripts", "mprescripts", "none",
	"mtable", "mtr", "mtd", "semantics", "annotation", "menclose",
]);

const ATTRIBUTES = new Set([
	"display", "displaystyle", "mathvariant", "scriptlevel", "stretchy", "fence", "separator", "lspace", "rspace",
	"minsize", "maxsize", "largeop", "movablelimits", "symmetric", "accent", "accentunder", "linethickness",
	"columnalign", "rowalign", "columnspacing", "rowspacing", "width", "height", "depth", "voffset", "notation", "form",
	"dir", "encoding",
]);

/** Keeps only MathML elements and presentation attributes: no scripts, links, styles or event handlers. */
function sanitize(element: Element): Element | undefined {
	if (element.namespaceURI !== MATHML || !ELEMENTS.has(element.localName)) return undefined;
	for (const attribute of Array.from(element.attributes)) {
		if (!ATTRIBUTES.has(attribute.localName) || attribute.namespaceURI) element.removeAttributeNode(attribute);
	}
	for (const child of Array.from(element.childNodes)) {
		if (child.nodeType === Node.TEXT_NODE) continue;
		if (child.nodeType !== Node.ELEMENT_NODE || !sanitize(child as Element)) child.remove();
	}
	return element;
}

/**
 * A formula as a MathML element for the widget's shadow tree, or undefined when MathLive has not loaded or the
 * LaTeX is not valid. The MathML is parsed as XML and sanitized before it enters the document.
 */
export function latexToMathElement(latex: string, document: Document, display = false): Element | undefined {
	if (!module || !latex.trim()) return undefined;
	let markup: string;
	try {
		markup = module.convertLatexToMathMl(latex);
	} catch {
		return undefined;
	}
	const parsed = new DOMParser().parseFromString(`<math xmlns="${MATHML}">${markup}</math>`, "application/xml");
	if (parsed.getElementsByTagName("parsererror").length) return undefined;
	const root = sanitize(parsed.documentElement);
	if (!root) return undefined;
	if (display) root.setAttribute("display", "block");
	return document.importNode(root, true);
}

/** A spoken form of a formula for screen readers, or the LaTeX when MathLive has not loaded. */
export function speakable(latex: string): string {
	try {
		return module?.convertLatexToSpeakableText(latex) ?? latex;
	} catch {
		return latex;
	}
}
