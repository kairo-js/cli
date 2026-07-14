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
