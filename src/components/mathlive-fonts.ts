/** The KaTeX fonts of MathLive, bundled as data URLs. Loaded together with MathLive, not with the widgets. */
import AmsRegular from "../../node_modules/mathlive/fonts/KaTeX_AMS-Regular.woff2";
import MainBold from "../../node_modules/mathlive/fonts/KaTeX_Main-Bold.woff2";
import MainBoldItalic from "../../node_modules/mathlive/fonts/KaTeX_Main-BoldItalic.woff2";
import MainItalic from "../../node_modules/mathlive/fonts/KaTeX_Main-Italic.woff2";
import MainRegular from "../../node_modules/mathlive/fonts/KaTeX_Main-Regular.woff2";
import MathBoldItalic from "../../node_modules/mathlive/fonts/KaTeX_Math-BoldItalic.woff2";
import MathItalic from "../../node_modules/mathlive/fonts/KaTeX_Math-Italic.woff2";
import Size1 from "../../node_modules/mathlive/fonts/KaTeX_Size1-Regular.woff2";
import Size2 from "../../node_modules/mathlive/fonts/KaTeX_Size2-Regular.woff2";
import Size3 from "../../node_modules/mathlive/fonts/KaTeX_Size3-Regular.woff2";
import Size4 from "../../node_modules/mathlive/fonts/KaTeX_Size4-Regular.woff2";

export type Font = [family: string, url: string, descriptors?: FontFaceDescriptors];

export const FONTS: Font[] = [
	["KaTeX_Main", MainRegular],
	["KaTeX_Main", MainBold, { weight: "bold" }],
	["KaTeX_Main", MainItalic, { style: "italic" }],
	["KaTeX_Main", MainBoldItalic, { style: "italic", weight: "bold" }],
	["KaTeX_Math", MathItalic, { style: "italic" }],
	["KaTeX_Math", MathBoldItalic, { style: "italic", weight: "bold" }],
	["KaTeX_AMS", AmsRegular],
	["KaTeX_Size1", Size1],
	["KaTeX_Size2", Size2],
	["KaTeX_Size3", Size3],
	["KaTeX_Size4", Size4],
];
