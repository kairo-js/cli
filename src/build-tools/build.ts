import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { bundle } from "./bundle.js";
import { ciPrepare } from "./ci-prepare.js";
import { deploy } from "./deploy.js";

export interface BuildOptions {
    readonly ci?: boolean;
}

export function clean(rootDir: string): void {
    fs.rmSync(path.join(rootDir, "BP", "scripts"), { recursive: true, force: true });
}

export function typecheck(rootDir: string): void {
    const tscPath = path.join(rootDir, "node_modules", "typescript", "bin", "tsc");
    const command = fs.existsSync(tscPath) ? process.execPath : "npx";
    const args = fs.existsSync(tscPath) ? [tscPath, "--noEmit"] : ["tsc", "--noEmit"];
    const result = spawnSync(command, args, {
        cwd: rootDir,
        stdio: "inherit",
        shell: false,
    });

    if (result.error) throw result.error;
    if (result.status !== 0) {
        throw new Error(`TypeScript typecheck failed with exit code ${result.status ?? "unknown"}.`);
    }
}

export async function build(rootDir: string, options: BuildOptions = {}): Promise<void> {
    clean(rootDir);
    typecheck(rootDir);
    await bundle(rootDir);

    if (options.ci) {
        await ciPrepare(rootDir);
        return;
    }

    await deploy(rootDir);
}
