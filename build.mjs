import { cp, mkdir, rm } from "node:fs/promises";
import { context } from "esbuild";

const bin = "com.rgpaul.vlc.sdPlugin/bin";

await rm(bin, { recursive: true, force: true });
await mkdir(bin, { recursive: true });
await cp("src/recycle.ps1", `${bin}/recycle.ps1`);

const ctx = await context({
	entryPoints: ["src/plugin.ts"],
	outfile: `${bin}/plugin.mjs`,
	bundle: true,
	platform: "node",
	format: "esm",
	target: "node24",
	// "ws" is CommonJS and calls require() for Node's built-in modules.
	banner: { js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);' },
	logLevel: "info",
});

if (process.argv.includes("--watch")) {
	await ctx.watch();
} else {
	await ctx.rebuild();
	await ctx.dispose();
}
