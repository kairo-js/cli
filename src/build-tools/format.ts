import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

interface PrettierApi {
  format(source: string, options: Record<string, unknown>): Promise<string>;
  resolveConfig(filePath: string): Promise<Record<string, unknown> | null>;
}

export async function formatGeneratedScripts(rootDir: string): Promise<void> {
  const prettierPath = path.join(rootDir, "node_modules", "prettier", "index.mjs");
  if (!fs.existsSync(prettierPath)) {
    throw new Error("Prettier not found. Run the pack's package manager install before building.");
  }

  const prettier = (await import(pathToFileURL(prettierPath).href)) as PrettierApi;
  for (const filePath of collectJavaScriptFiles(path.join(rootDir, "BP", "scripts"))) {
    const source = fs.readFileSync(filePath, "utf8");
    const config = (await prettier.resolveConfig(filePath)) ?? {};
    const formatted = await prettier.format(source, { ...config, filepath: filePath });
    fs.writeFileSync(filePath, formatted);
  }
}

function collectJavaScriptFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];

  const files: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const entryPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectJavaScriptFiles(entryPath));
    } else if (entry.isFile() && entry.name.endsWith(".js")) {
      files.push(entryPath);
    }
  }

  return files;
}
