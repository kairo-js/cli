import fs from "node:fs";
import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/index.ts", "src/bin.ts"],
  format: ["esm"],
  dts: true,
  outDir: "lib",
  clean: true,
  splitting: false,
  minify: false,
  external: ["esbuild"],
  onSuccess: async () => fs.chmodSync("lib/bin.js", 0o755),
});
