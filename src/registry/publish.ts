import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import type { AddonProperties, SemVer } from "@kairo-js/properties";

export interface PublishOptions {
  readonly file: string;
  readonly registry?: string;
  readonly token?: string;
}

function semver(version: SemVer): string {
  return `${version.major}.${version.minor}.${version.patch}`
    + (version.prerelease ? `-${version.prerelease}` : "")
    + (version.build ? `+${version.build}` : "");
}

export async function publish(rootDir: string, options: PublishOptions): Promise<void> {
  const token = options.token ?? process.env.KAIRO_TOKEN;
  if (!token) throw new Error("KAIRO_TOKEN is required. Create an API token on kairojs.com first.");

  const archivePath = path.resolve(rootDir, options.file);
  if (!fs.existsSync(archivePath) || !fs.statSync(archivePath).isFile()) {
    throw new Error(`Release ZIP not found: ${archivePath}`);
  }
  if (path.extname(archivePath).toLowerCase() !== ".zip") {
    throw new Error("The release file must be a .zip archive.");
  }

  const propertiesPath = path.join(rootDir, "BP", "scripts", "properties.js");
  if (!fs.existsSync(propertiesPath)) {
    throw new Error("BP/scripts/properties.js not found. Run kairo build-ci before publishing.");
  }
  const imported = await import(`${pathToFileURL(propertiesPath).href}?publish=${Date.now()}`) as { properties?: AddonProperties };
  const properties = imported.properties;
  if (!properties?.id || !properties.header?.version || !properties.header.min_engine_version) {
    throw new Error("Generated properties are missing registry metadata.");
  }

  const version = semver(properties.header.version);
  const engine = properties.header.min_engine_version;
  const manifest = {
    schemaVersion: 1,
    addonId: properties.id.toLowerCase(),
    version,
    minimumEngineVersion: `${engine.major}.${engine.minor}.${engine.patch}`,
    minecraftDependencies: Object.fromEntries((properties.minecraftDependencies ?? []).map((item) => [item.module_name, item.version])),
    dependencies: properties.dependencies ?? {},
    optionalDependencies: properties.optionalDependencies ?? {},
    peerDependencies: properties.peerDependencies ?? {},
  };

  const form = new FormData();
  form.set("version", version);
  form.set("manifest", JSON.stringify(manifest));
  form.set("file", new Blob([fs.readFileSync(archivePath)], { type: "application/zip" }), path.basename(archivePath));

  const registry = (options.registry ?? process.env.KAIRO_REGISTRY_URL ?? "https://kairojs.com").replace(/\/$/, "");
  const response = await fetch(`${registry}/api/v1/addons/${encodeURIComponent(manifest.addonId)}/versions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Kairo registry rejected the release (${response.status}): ${body}`);
  }
}
