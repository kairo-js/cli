import fs from "node:fs";
import path from "node:path";
import type { AddonProperties } from "@kairo-js/properties";
import { getSafeFolderName } from "./path-utils.js";

const LANG_FILE_NAMES = ["ja_JP.lang", "en_US.lang"] as const;

function toLangValue(value: string): string {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : " ";
}

function hasLangKey(content: string, key: string): boolean {
    const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`^${escapedKey}=`, "m").test(content);
}

export function writeLangHeaderEntries(rootDir: string, properties: Pick<AddonProperties, "id" | "header">): void {
    const safeId = getSafeFolderName(properties.id, "addon id");
    const nameKey = `${safeId}.name`;
    const descriptionKey = `${safeId}.description`;
    const nameEntry = `${nameKey}=${toLangValue(properties.header.name)}`;
    const descriptionEntry = `${descriptionKey}=${toLangValue(properties.header.description)}`;

    const textsDir = path.join(rootDir, "RP", "texts");
    fs.mkdirSync(textsDir, { recursive: true });

    for (const fileName of LANG_FILE_NAMES) {
        const filePath = path.join(textsDir, fileName);
        const existing = fs.existsSync(filePath) ? fs.readFileSync(filePath, "utf-8") : "";

        const missingEntries: string[] = [];
        if (!hasLangKey(existing, nameKey)) missingEntries.push(nameEntry);
        if (!hasLangKey(existing, descriptionKey)) missingEntries.push(descriptionEntry);

        if (missingEntries.length === 0) continue;

        fs.writeFileSync(filePath, `${missingEntries.join("\n")}\n${existing}`, "utf-8");
    }
}
