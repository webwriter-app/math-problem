// Minifies the production build in place: every JavaScript and CSS file under dist/, the widget entries as well as
// their shared and lazy chunks (MathLive, its fonts, the formula parser). @webwriter/build does not minify.
// Module syntax, file names and export names stay, so the chunks still import each other; legal comments stay
// where they are. Names are not kept (`keepNames`): no code here reads them, and the helper that keeps them
// breaks the static blocks of the formula parser when the build is bundled again. It uses the esbuild of
// @webwriter/build, which made the build, so the package declares no esbuild of its own.
import { readdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { transform } = createRequire(require.resolve("@webwriter/build/tsconfig.json"))("esbuild");

const dist = fileURLToPath(new URL("../dist/", import.meta.url));

async function* files(directory) {
	for (const entry of await readdir(directory, { withFileTypes: true })) {
		const path = join(directory, entry.name);
		if (entry.isDirectory()) yield* files(path);
		else if (/\.(js|css)$/.test(entry.name)) yield path;
	}
}

let before = 0;
let after = 0;
for await (const path of files(dist)) {
	const source = await readFile(path, "utf8");
	const css = path.endsWith(".css");
	const { code } = await transform(source, {
		loader: css ? "css" : "js",
		format: css ? undefined : "esm",
		target: "es2022",
		minify: true,
		legalComments: "inline",
		charset: "utf8",
	});
	await writeFile(path, code);
	const [sourceSize, codeSize] = [Buffer.byteLength(source), Buffer.byteLength(code)];
	before += sourceSize;
	after += codeSize;
	if (sourceSize > 100_000) console.log(`${relative(dist, path)}: ${Math.round(sourceSize / 1024)} KB → ${Math.round(codeSize / 1024)} KB`);
}
console.log(`dist: ${Math.round(before / 1024)} KB → ${Math.round(after / 1024)} KB`);
