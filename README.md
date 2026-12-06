# Duel

A modular Minecraft Bedrock 1v1 minigame project.

## Development

Requirements: Node.js 22+

```sh
npm install
npm run typecheck
npm run build
npm run package
```

The packaged add-on is written to `dist/packages/Duel.mcaddon`.

## GitHub Actions

Push to `main` or run the workflow manually. The workflow builds the add-on and uploads `Duel.mcaddon` as a workflow artifact.

## Runtime dependency

The behavior pack declares `@minecraft/server` 2.11.0. The package is externalized during bundling and is provided by Minecraft.

## Initial scope

- Modular TypeScript source
- esbuild ESM bundle
- Bedrock behavior-pack manifest
- GitHub Actions build artifact

Matchmaking and match rules are intentionally left as the next implementation step.
