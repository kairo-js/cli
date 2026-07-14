import fs from "node:fs";
import path from "node:path";
import type { AddonProperties } from "@kairo-js/properties";

export interface KairoBuildConfig {
    readonly platform?: "node" | "neutral";
}

export interface ResolvedBuildConfig {
    readonly platform: "node" | "neutral";
    readonly mainFields?: string[];
    readonly entryPoints: string[];
    readonly external: string[];
}

interface PackageJson {
    readonly dependencies?: Record<string, string>;
    readonly devDependencies?: Record<string, string>;
    readonly kairoBuild?: KairoBuildConfig;
}

function readPackageJson(rootDir: string): PackageJson {
    const pkgPath = path.join(rootDir, "package.json");
    return JSON.parse(fs.readFileSync(pkgPath, "utf-8")) as PackageJson;
}

/**
 * external は @minecraft/* 依存を package.json から自動抽出する。
 * ハードコードすると新しいモジュール追加時に更新漏れが起きるため。
 */
export function resolveBuildConfig(rootDir: string): ResolvedBuildConfig {
    const pkg = readPackageJson(rootDir);
    const platform = pkg.kairoBuild?.platform ?? "node";

    const allDeps = { ...pkg.dependencies, ...pkg.devDependencies };
    const external = Object.keys(allDeps).filter((name) => name.startsWith("@minecraft/"));

    return {
        platform,
        mainFields: platform === "neutral" ? ["module", "main"] : undefined,
        entryPoints: ["src/index.ts", "src/properties.ts"],
        external,
    };
}

export function isAddonDevMode(properties: AddonProperties): boolean {
    return properties.header.version.prerelease === "dev"
        || ((properties.tags as readonly string[] | undefined)?.includes("dev") ?? false);
}

export function isSourceDevMode(rootDir: string): boolean {
    const propertiesPath = path.join(rootDir, "src", "properties.ts");
    if (!fs.existsSync(propertiesPath)) return false;

    const source = fs.readFileSync(propertiesPath, "utf-8");
    return /prerelease\s*:\s*["']dev["']/.test(source)
        || /tags\s*:\s*\[[^\]]*["']dev["']/.test(source);
}

export function resolveInstalledModuleVersion(rootDir: string, moduleName: string): string | undefined {
    const pkgPath = path.join(rootDir, "node_modules", ...moduleName.split("/"), "package.json");
    if (!fs.existsSync(pkgPath)) return undefined;

    const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf-8")) as { version?: string };
    return pkg.version;
}
