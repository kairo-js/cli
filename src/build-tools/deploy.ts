import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import fse from "fs-extra";
import { writeLangHeaderEntries } from "./lang.js";
import { writeManifests } from "./manifest.js";
import { writePackIcon } from "./pack-icon.js";
import { getSafeFolderName } from "./path-utils.js";

function resolveMinecraftDevPaths(addonName: string, type: "behavior" | "resource"): string[] {
    const userHome = os.homedir();
    const devFolder = type === "behavior" ? "development_behavior_packs" : "development_resource_packs";
    const roots = [
        path.join(userHome, "AppData", "Roaming", "Minecraft Bedrock", "Users", "Shared", "games", "com.mojang"),
        path.join(userHome, "AppData", "Local", "Packages", "MICROSOFT.MINECRAFTUWP_8wekyb3d8bbwe", "LocalState", "games", "com.mojang"),
        path.join(userHome, "AppData", "Local", "Packages", "Microsoft.MinecraftWindowsBeta_8wekyb3d8bbwe", "LocalState", "games", "com.mojang"),
    ];

    const existingRoots = roots.filter((root) => fs.existsSync(root));
    if (existingRoots.length === 0) throw new Error("Bedrock com.mojang folder not found.");

    return existingRoots.map((root) => path.join(root, devFolder, addonName));
}

function setHiddenAttributeWindows(targetPath: string): void {
    const result = spawnSync("attrib", ["+h", targetPath, "/l"], { stdio: "pipe" });
    if (result.status !== 0) {
        const stderr = result.stderr?.toString().trim();
        const stdout = result.stdout?.toString().trim();
        const detail = stderr || stdout || `exit code ${result.status}`;
        throw new Error(`Failed to set hidden attribute: ${detail}`);
    }
}

function replacePathWithJunction(targetPath: string, linkPath: string): void {
    if (fs.existsSync(linkPath)) {
        const stat = fs.lstatSync(linkPath);
        if (stat.isDirectory() && !stat.isSymbolicLink()) {
            fse.emptyDirSync(linkPath);
        }
        fs.rmSync(linkPath, { recursive: true, force: true });
    }

    const linkParent = path.dirname(linkPath);
    fse.ensureDirSync(linkParent);
    fs.symlinkSync(targetPath, linkPath, "junction");
    setHiddenAttributeWindows(linkPath);
}

export async function deploy(rootDir: string): Promise<void> {
    if (process.platform !== "win32") {
        return;
    }

    const { bpManifest, rpManifest, properties } = await writeManifests(rootDir);

    writePackIcon(rootDir, properties);
    writeLangHeaderEntries(rootDir, properties);

    const bpDisplayName = bpManifest?.header?.name;
    if (!bpDisplayName) throw new Error("BP addon name not found.");

    const bpFolderName = properties.id;
    if (!bpFolderName) throw new Error("Addon id not found in properties.");
    const safeFolderName = getSafeFolderName(bpFolderName, "addon id");

    const bpDir = path.join(rootDir, "BP");
    for (const dstBP of resolveMinecraftDevPaths(safeFolderName, "behavior")) {
        replacePathWithJunction(bpDir, dstBP);
    }

    if (rpManifest) {
        const rpDisplayName = rpManifest.header?.name;
        if (!rpDisplayName) throw new Error("RP addon name not found.");

        const rpDir = path.join(rootDir, "RP");
        for (const dstRP of resolveMinecraftDevPaths(safeFolderName, "resource")) {
            replacePathWithJunction(rpDir, dstRP);
        }
    }
}
