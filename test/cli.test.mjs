import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { runCli } from "../lib/index.js";

function harness() {
  const calls = [];
  const output = [];
  const tools = {
    build: async (...args) => calls.push(["build", ...args]),
    bundle: async (...args) => calls.push(["bundle", ...args]),
    ciPrepare: async (...args) => calls.push(["ci-prepare", ...args]),
    clean: (...args) => calls.push(["clean", ...args]),
    deploy: async (...args) => calls.push(["deploy", ...args]),
    sync: (...args) => { calls.push(["sync", ...args]); return 0; },
    typecheck: (...args) => calls.push(["typecheck", ...args]),
    publish: async (...args) => calls.push(["publish", ...args]),
  };
  const io = { log: (value) => output.push(value), error: (value) => output.push(value) };
  return { calls, output, tools, io };
}

test("build delegates to build-tools", async () => {
  const h = harness();
  assert.equal(await runCli(["build"], "/addon", h.tools, h.io), 0);
  assert.deepEqual(h.calls, [["build", "/addon"]]);
});

test("sync --check preserves check semantics", async () => {
  const h = harness();
  assert.equal(await runCli(["sync", "--check"], "/addon", h.tools, h.io), 0);
  assert.deepEqual(h.calls, [["sync", "/addon", { overwrite: false, check: true }]]);
});

test("publish delegates with release file and registry", async () => {
  const h = harness();
  assert.equal(await runCli(["publish", "--file", "release.zip", "--registry", "http://localhost:3000"], "/addon", h.tools, h.io), 0);
  assert.deepEqual(h.calls, [["publish", "/addon", { file: "release.zip", registry: "http://localhost:3000" }]]);
  assert.match(h.output[0], /successfully/);
});

test("publish requires a release file", async () => {
  const h = harness();
  assert.equal(await runCli(["publish"], "/addon", h.tools, h.io), 1);
  assert.match(h.output[0], /requires --file/);
  assert.deepEqual(h.calls, []);
});

test("integrated init writes project templates without build-tools", async () => {
  const rootDir = fs.mkdtempSync(path.join(os.tmpdir(), "kairo-cli-test-"));
  fs.writeFileSync(path.join(rootDir, "package.json"), JSON.stringify({ name: "example-addon" }));
  try {
    assert.equal(await runCli(["init"], rootDir), 0);
    assert.equal(fs.existsSync(path.join(rootDir, "tsconfig.json")), true);
    assert.equal(fs.existsSync(path.join(rootDir, ".github", "workflows", "release.yml")), true);
    assert.match(fs.readFileSync(path.join(rootDir, ".github", "workflows", "release.yml"), "utf8"), /example-addon/);
  } finally {
    fs.rmSync(rootDir, { recursive: true, force: true });
  }
});
