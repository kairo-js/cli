import {
  build,
  bundle,
  ciPrepare,
  clean,
  deploy,
  sync,
  typecheck,
} from "./build-tools/index.js";
import { publish, type PublishOptions } from "./registry/publish.js";

export const CLI_VERSION = "0.1.1-beta";

export interface BuildToolCommands {
  build(rootDir: string, options?: { readonly ci?: boolean }): Promise<void>;
  bundle(rootDir: string): Promise<void>;
  ciPrepare(rootDir: string): Promise<void>;
  clean(rootDir: string): void;
  deploy(rootDir: string): Promise<void>;
  sync(rootDir: string, options?: { readonly check?: boolean; readonly overwrite?: boolean }): number;
  typecheck(rootDir: string): void;
  publish(rootDir: string, options: PublishOptions): Promise<void>;
}

export interface CliIO {
  log(message: string): void;
  error(message: string): void;
}

const defaultTools: BuildToolCommands = { build, bundle, ciPrepare, clean, deploy, sync, typecheck, publish };
const defaultIO: CliIO = { log: console.log, error: console.error };

const usage = `Kairo CLI ${CLI_VERSION}

Usage: kairo <command> [options]

Development commands:
  init          Add missing shared project configuration
  sync          Update shared project configuration
  build         Type-check, bundle, and deploy locally
  build-ci      Build and prepare generated pack files for CI
  clean         Remove generated scripts
  typecheck     Run the TypeScript type checker
  bundle        Bundle source files into BP/scripts
  deploy        Link the pack into Minecraft on Windows
  ci-prepare    Generate manifests, icons, and language entries

Registry commands:
  publish       Publish a release ZIP to kairojs.com

Publish options:
  --file <zip>      Release ZIP to upload (required)
  --registry <url>  Registry base URL (defaults to KAIRO_REGISTRY_URL or kairojs.com)

Global options:
  -h, --help    Show this help
  -v, --version Show the CLI version`;

export async function runCli(
  args = process.argv.slice(2),
  rootDir = process.cwd(),
  tools: BuildToolCommands = defaultTools,
  io: CliIO = defaultIO,
): Promise<number> {
  const [command, ...rest] = args;
  if (!command || command === "help" || command === "-h" || command === "--help") {
    io.log(usage);
    return 0;
  }
  if (command === "-v" || command === "--version") {
    io.log(CLI_VERSION);
    return 0;
  }

  switch (command) {
    case "init": return tools.sync(rootDir, { overwrite: false });
    case "sync": return tools.sync(rootDir, { overwrite: !rest.includes("--check"), check: rest.includes("--check") });
    case "build": await tools.build(rootDir); return 0;
    case "build-ci": await tools.build(rootDir, { ci: true }); return 0;
    case "clean": tools.clean(rootDir); return 0;
    case "typecheck": tools.typecheck(rootDir); return 0;
    case "bundle": await tools.bundle(rootDir); return 0;
    case "deploy": await tools.deploy(rootDir); return 0;
    case "ci-prepare": await tools.ciPrepare(rootDir); return 0;
    case "publish": {
      const valueAfter = (name: string) => {
        const index = rest.indexOf(name);
        return index >= 0 ? rest[index + 1] : undefined;
      };
      const file = valueAfter("--file");
      if (!file) {
        io.error("kairo publish requires --file <release.zip>.");
        return 1;
      }
      await tools.publish(rootDir, { file, registry: valueAfter("--registry") });
      io.log("Release published successfully.");
      return 0;
    }
    default:
      io.error(`Unknown command: "${command}"\nRun "kairo --help" to see available commands.`);
      return 1;
  }
}
