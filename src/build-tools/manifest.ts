import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import type {
    AddonHeader,
    AddonMetadata,
    AddonProperties,
    EngineVersion,
    MinecraftDependency,
    SemVer,
} from "@kairo-js/properties";
import { isAddonDevMode, resolveInstalledModuleVersion } from "./config.js";

const UUID_STORE_FILE = ".uuid.json";
const VERSION_STORE_FILE = ".manifest-version.json";
const SERVER_GAMETEST_MANIFEST_VERSION = "1.0.0-beta";

interface UUIDStore {
    bp: {
        header: string;
        module: { data: string; script: string };
    };
    rp: {
        header: string;
        modules: { resources: string };
    };
}

interface ManifestHeader {
    name: string;
    description: string;
    version: string;
    uuid: string;
    min_engine_version: [number, number, number];
}

interface ManifestModule {
    type: string;
    uuid: string;
    version: [number, number, number];
    language?: string;
    entry?: string;
}

interface ManifestDependency {
    module_name?: string;
    uuid?: string;
    version: string | [number, number, number];
}

export interface Manifest {
    format_version: number;
    metadata?: Record<string, unknown>;
    header: ManifestHeader;
    modules: ManifestModule[];
    dependencies?: ManifestDependency[];
    capabilities?: string[];
}

const uuidStorePath = (rootDir: string) => path.join(rootDir, ".build", UUID_STORE_FILE);
const versionStorePath = (rootDir: string) => path.join(rootDir, ".build", VERSION_STORE_FILE);

function toVersionString(v: SemVer): string {
    return `${v.major}.${v.minor}.${v.patch}`;
}

function toDisplayVersionString(v: SemVer): string {
    let s = toVersionString(v);
    if (v.prerelease) s += `-${v.prerelease}`;
    if (v.build) s += `+${v.build}`;
    return s;
}

function toManifestTriple(v: SemVer | EngineVersion): [number, number, number] {
    return [v.major, v.minor, v.patch];
}

function compareVersion(a: SemVer, b: SemVer): number {
    if (a.major !== b.major) return a.major - b.major;
    if (a.minor !== b.minor) return a.minor - b.minor;
    return a.patch - b.patch;
}

function incrementPatch(v: SemVer): SemVer {
    return { ...v, patch: v.patch + 1 };
}

function loadStoredVersion(rootDir: string): SemVer | null {
    const p = versionStorePath(rootDir);
    if (!fs.existsSync(p)) return null;
    return (JSON.parse(fs.readFileSync(p, "utf-8")) as { version: SemVer }).version;
}

function saveStoredVersion(rootDir: string, version: SemVer): void {
    const p = versionStorePath(rootDir);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, JSON.stringify({ version }, null, 2), "utf-8");
}

function loadOrCreateUUIDStore(rootDir: string): UUIDStore {
    const p = uuidStorePath(rootDir);

    let raw: (Partial<UUIDStore> & { rp?: { module?: string } }) | null = null;
    if (fs.existsSync(p)) {
        raw = JSON.parse(fs.readFileSync(p, "utf-8"));
    }

    const store: UUIDStore = {
        bp: {
            header: raw?.bp?.header ?? randomUUID(),
            module: {
                data: raw?.bp?.module?.data ?? randomUUID(),
                script: raw?.bp?.module?.script ?? randomUUID(),
            },
        },
        rp: {
            header: raw?.rp?.header ?? randomUUID(),
            modules: {
                resources: raw?.rp?.modules?.resources ?? raw?.rp?.module ?? randomUUID(),
            },
        },
    };

    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, JSON.stringify(store, null, 2), "utf-8");
    return store;
}

function resolveInstalledKairoVersion(rootDir: string): string {
    return resolveInstalledModuleVersion(rootDir, "@kairo-js/router") ?? "0.0.0";
}

/**
 * バージョンをハードコードすると、他リポジトリと食い違う (実際に @minecraft/server
 * 2.4.0 vs 2.8.0 の食い違いが発生していた)。インストール済みバージョンを都度読むことで
 * 常に実体と一致させる。
 */
function resolveDefaultBPDependencyVersion(rootDir: string, moduleName: string): string {
    const version = resolveInstalledModuleVersion(rootDir, moduleName);
    if (!version) {
        throw new Error(
            `Cannot resolve installed version of "${moduleName}" under node_modules. ` +
                "It must be installed to determine the manifest dependency version.",
        );
    }
    return version;
}

function buildCommon(header: AddonHeader, metadata: AddonMetadata | undefined, version: SemVer, kairoVersion: string) {
    const baseMetadata: Record<string, unknown> = { ...(metadata ?? {}) };

    const generatedWith = {
        ...((baseMetadata.generated_with as Record<string, unknown>) ?? {}),
        kairo: [kairoVersion],
    };

    return {
        metadata: {
            ...baseMetadata,
            generated_with: generatedWith,
        },
        header: {
            name: `${header.name} - v${toDisplayVersionString(header.version)}`,
            description: header.description,
            version: toVersionString(version),
            min_engine_version: toManifestTriple(header.min_engine_version),
        },
    };
}

function buildBPDependencies(
    rootDir: string,
    propDeps: MinecraftDependency[] | undefined,
    rpHeaderUUID: string,
    version: SemVer,
    devMode: boolean,
): ManifestDependency[] {
    const result: ManifestDependency[] = Array.isArray(propDeps) ? [...propDeps] : [];

    const hasServer = result.some((d) => d.module_name === "@minecraft/server");
    const hasServerUI = result.some((d) => d.module_name === "@minecraft/server-ui");
    const hasGameTest = result.some((d) => d.module_name === "@minecraft/server-gametest");

    if (!hasServer) {
        result.push({
            module_name: "@minecraft/server",
            version: resolveDefaultBPDependencyVersion(rootDir, "@minecraft/server"),
        });
    }

    if (!hasServerUI) {
        result.push({
            module_name: "@minecraft/server-ui",
            version: resolveDefaultBPDependencyVersion(rootDir, "@minecraft/server-ui"),
        });
    }

    if (devMode && !hasGameTest) {
        result.push({
            module_name: "@minecraft/server-gametest",
            version: SERVER_GAMETEST_MANIFEST_VERSION,
        });
    }

    result.push({
        uuid: rpHeaderUUID,
        version: toManifestTriple(version),
    });

    return result;
}

function buildBP(
    rootDir: string,
    common: ReturnType<typeof buildCommon>,
    uuids: UUIDStore,
    version: SemVer,
    propDependencies: MinecraftDependency[] | undefined,
    devMode: boolean,
): Manifest {
    return {
        format_version: 2,
        ...common,
        header: {
            ...common.header,
            uuid: uuids.bp.header,
        },
        modules: [
            {
                type: "data",
                uuid: uuids.bp.module.data,
                version: toManifestTriple(version),
            },
            {
                type: "script",
                language: "javascript",
                entry: "scripts/index.js",
                uuid: uuids.bp.module.script,
                version: toManifestTriple(version),
            },
        ],
        dependencies: buildBPDependencies(rootDir, propDependencies, uuids.rp.header, version, devMode),
        capabilities: ["script_eval"],
    };
}

function buildRP(common: ReturnType<typeof buildCommon>, uuids: UUIDStore, version: SemVer): Manifest {
    return {
        format_version: 2,
        ...common,
        header: {
            ...common.header,
            uuid: uuids.rp.header,
        },
        modules: [
            {
                type: "resources",
                uuid: uuids.rp.modules.resources,
                version: toManifestTriple(version),
            },
        ],
        dependencies: [
            {
                uuid: uuids.bp.header,
                version: toManifestTriple(version),
            },
        ],
    };
}

export interface WriteManifestsResult {
    bpManifest: Manifest;
    rpManifest: Manifest;
    versionString: string;
    properties: AddonProperties;
}

export async function writeManifests(rootDir: string): Promise<WriteManifestsResult> {
    const propertiesPath = path.join(rootDir, "BP", "scripts", "properties.js");
    const { properties } = (await import(pathToFileURL(propertiesPath).href)) as {
        properties: AddonProperties;
    };

    const declaredVersion = properties.header.version;
    const storedVersion = loadStoredVersion(rootDir);

    const finalVersion =
        storedVersion && compareVersion(storedVersion, declaredVersion) >= 0
            ? incrementPatch(storedVersion)
            : declaredVersion;

    const uuids = loadOrCreateUUIDStore(rootDir);

    const kairoVersion = resolveInstalledKairoVersion(rootDir);
    const common = buildCommon(properties.header, properties.metadata, finalVersion, kairoVersion);
    const devMode = isAddonDevMode(properties);

    const bpManifest = buildBP(rootDir, common, uuids, finalVersion, properties.minecraftDependencies, devMode);
    const rpManifest = buildRP(common, uuids, finalVersion);

    fs.mkdirSync(path.join(rootDir, "BP"), { recursive: true });
    fs.mkdirSync(path.join(rootDir, "RP"), { recursive: true });

    fs.writeFileSync(path.join(rootDir, "BP", "manifest.json"), JSON.stringify(bpManifest, null, 2), "utf-8");
    fs.writeFileSync(path.join(rootDir, "RP", "manifest.json"), JSON.stringify(rpManifest, null, 2), "utf-8");

    saveStoredVersion(rootDir, finalVersion);

    return {
        bpManifest,
        rpManifest,
        versionString: toVersionString(finalVersion),
        properties,
    };
}
