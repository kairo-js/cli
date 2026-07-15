# @kairo-js/cli

The official CLI for Kairo add-on development and the future kairojs.com registry.

## Install

```sh
pnpm add -D @kairo-js/cli
```

## Commands

```sh
kairo init
kairo sync
kairo sync --check
kairo build
kairo build-ci
kairo clean
kairo typecheck
kairo bundle
kairo deploy
kairo ci-prepare
```

The build, manifest, deployment, and project synchronization tools are built directly into this package.

`kairo publish` is reserved for a future release that will authenticate with and publish add-ons to kairojs.com.

## UUID Policy

Kairo intentionally does not derive pack UUIDs from stable add-on IDs.

Kairo manages add-on versions inside a world. If UUIDs were shared or deterministically derived across versions, Minecraft would collapse distinct add-on versions into the same pack identity before Kairo can reason about them. Generated UUIDs are therefore stored in `.build/.uuid.json` and may differ between released versions.

Do not replace this behavior with add-on-ID-based deterministic UUID generation unless the in-world version-management model changes.
