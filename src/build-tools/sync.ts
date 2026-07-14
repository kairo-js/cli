import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export interface SyncOptions {
    readonly check?: boolean;
    readonly overwrite?: boolean;
}

interface PackageJson {
    readonly name?: string;
    readonly kairoBuild?: {
        readonly artifactName?: string;
    };
}

const TEMPLATE_FILES = [
    { src: ".prettierrc", dst: ".prettierrc" },
    { src: ".prettierignore", dst: ".prettierignore" },
    { src: "gitignore", dst: ".gitignore" },
    { src: ".vscode/settings.json", dst: ".vscode/settings.json" },
    { src: ".vscode/extensions.json", dst: ".vscode/extensions.json" },
    { src: ".github/workflows/release.yml", dst: ".github/workflows/release.yml", transform: renderReleaseWorkflow },
    { src: "pnpm-workspace.yaml", dst: "pnpm-workspace.yaml" },
    { src: "tsconfig.json", dst: "tsconfig.json" },
] as const;

function packageRootDir(): string {
    return path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
}

function templateRootDir(): string {
    return path.join(packageRootDir(), "templates", "pack");
}

function readText(filePath: string): string {
    return fs.readFileSync(filePath, "utf-8").replace(/\r\n/g, "\n");
}

function readPackageJson(rootDir: string): PackageJson {
    const packagePath = path.join(rootDir, "package.json");
    return JSON.parse(readText(packagePath)) as PackageJson;
}

function resolveArtifactName(rootDir: string): string {
    const packageJson = readPackageJson(rootDir);
    const configuredName = packageJson.kairoBuild?.artifactName?.trim();
    if (configuredName) return configuredName;

    const packageName = packageJson.name?.trim();
    if (!packageName) {
        throw new Error("package.json must define name or kairoBuild.artifactName for release workflow sync.");
    }

    return packageName.replace(/^@[^/]+\//, "");
}

function renderReleaseWorkflow(content: string, rootDir: string): string {
    return content.replaceAll("__ARTIFACT_NAME__", resolveArtifactName(rootDir));
}

function writeText(filePath: string, content: string): void {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, content, "utf-8");
}

export function sync(rootDir: string, options: SyncOptions = {}): number {
    const templateRoot = templateRootDir();
    let changed = false;

    for (const template of TEMPLATE_FILES) {
        const src = path.join(templateRoot, template.src);
        const dst = path.join(rootDir, template.dst);
        const sourceContent = readText(src);
        const next = "transform" in template ? template.transform(sourceContent, rootDir) : sourceContent;
        const exists = fs.existsSync(dst);
        const current = exists ? readText(dst) : undefined;
        const needsWrite = current !== next;

        if (!needsWrite) continue;

        changed = true;
        if (options.check) {
            console.error(`[sync] ${template.dst} is out of date.`);
            continue;
        }

        if (!options.overwrite && exists) {
            console.log(`[init] skipped existing ${template.dst}`);
            continue;
        }

        writeText(dst, next);
        console.log(`[sync] wrote ${template.dst}`);
    }

    if (options.check && changed) return 1;
    return 0;
}
