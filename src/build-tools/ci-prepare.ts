import { writeLangHeaderEntries } from "./lang.js";
import { writeManifests } from "./manifest.js";
import { writePackIcon } from "./pack-icon.js";

export async function ciPrepare(rootDir: string): Promise<void> {
    const { properties } = await writeManifests(rootDir);
    writePackIcon(rootDir, properties);
    writeLangHeaderEntries(rootDir, properties);
}
