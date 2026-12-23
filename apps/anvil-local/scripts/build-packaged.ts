import { cp, mkdir, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import type { BunPlugin } from "bun";
import { scanRoutes } from "../src/route-table";

const PGLITE_FILES = [
	"pglite.wasm",
	"initdb.wasm",
	"pglite.data",
	"pg_trgm.tar.gz",
	"unaccent.tar.gz",
];

const appDir = path.resolve(import.meta.dir, "..");
const apiAppDir = path.resolve(appDir, "../api/src/app");
const dbDir = path.resolve(appDir, "../../packages/db");
const option = (name: string) =>
	process.argv
		.find((arg) => arg.startsWith(`--${name}=`))
		?.slice(name.length + 3);
const outdir = path.resolve(option("outdir") ?? path.join(appDir, "dist"));
const target = option("target") as Bun.Build.CompileTarget | undefined;

const routesPlugin: BunPlugin = {
	name: "anvil-routes",
	setup(build) {
		build.onResolve({ filter: /^anvil:routes$/ }, () => ({
			path: "routes",
			namespace: "anvil",
		}));
		build.onLoad({ filter: /.*/, namespace: "anvil" }, () => {
			const routes = scanRoutes(apiAppDir).map((route) => ({
				...route,
				source: route.file,
				file: path.relative(apiAppDir, route.file),
			}));
			const loaders = routes.map(
				({ file, source }) =>
					`${JSON.stringify(file)}: () => import(${JSON.stringify(source)})`,
			);
			return {
				loader: "js",
				resolveDir: apiAppDir,
				contents: `export const routes = ${JSON.stringify(
					routes.map(({ file, segments }) => ({ file, segments })),
				)};
const loaders = { ${loaders.join(",\n")} };
export const loadRoute = (file) => loaders[file]();`,
			};
		});
	},
};

await rm(outdir, { recursive: true, force: true });
await mkdir(path.join(outdir, "pglite"), { recursive: true });
const outfile = path.join(outdir, "anvil-backend");
const result = await Bun.build({
	entrypoints: [path.join(appDir, "src/packaged.ts")],
	plugins: [routesPlugin],
	define: { "process.env.NODE_ENV": '"production"' },
	compile: {
		...(target && { target }),
		outfile,
		autoloadDotenv: false,
		autoloadBunfig: false,
	},
	throw: false,
});
if (!result.success) {
	for (const log of result.logs) console.error(log);
	process.exit(1);
}

const pgliteDist = path.dirname(
	createRequire(path.join(dbDir, "package.json")).resolve(
		"@electric-sql/pglite",
	),
);
for (const file of PGLITE_FILES) {
	await cp(path.join(pgliteDist, file), path.join(outdir, "pglite", file));
}
await cp(path.join(dbDir, "drizzle"), path.join(outdir, "migrations"), {
	recursive: true,
	filter: (source) => !source.endsWith("_snapshot.json"),
});
console.log(`[anvil-local] wrote ${outdir}`);
