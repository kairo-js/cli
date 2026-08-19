import esbuild from "esbuild";
import { isSourceDevMode, resolveBuildConfig } from "./config.js";
import { formatGeneratedScripts } from "./format.js";

export async function bundle(rootDir: string): Promise<void> {
    const config = resolveBuildConfig(rootDir);
    const devMode = isSourceDevMode(rootDir);

    await esbuild.build({
        absWorkingDir: rootDir,
        entryPoints: config.entryPoints,
        bundle: true,
        format: "esm",
        platform: config.platform,
        target: "es2020",
        outdir: "BP/scripts",
        sourcemap: false,
        minify: true,
        legalComments: "none",
        mainFields: config.mainFields,
        external: config.external,
        plugins: devMode
            ? []
            : [
                {
                    name: "externalize-dev-gametests",
                    setup(build) {
                        build.onResolve({ filter: /^\.\/dev\/gametests$/ }, (args) => ({
                            path: args.path,
                            external: true,
                        }));
                    },
                },
            ],
    });

    await formatGeneratedScripts(rootDir);
}
