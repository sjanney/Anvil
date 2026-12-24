import { resolve } from "node:path";

const desktopDir = resolve(import.meta.dirname, "..");
const platform = process.env.TARGET_PLATFORM ?? process.platform;
const arch = process.env.TARGET_ARCH ?? process.arch;

const build = Bun.spawn(
	[
		"bun",
		"scripts/build-packaged.ts",
		`--target=bun-${platform}-${arch}`,
		`--outdir=${resolve(desktopDir, "dist/resources/backend")}`,
	],
	{
		cwd: resolve(desktopDir, "../anvil-local"),
		stdio: ["inherit", "inherit", "inherit"],
	},
);
process.exit(await build.exited);
