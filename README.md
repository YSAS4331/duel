# Duel

A modular Minecraft Bedrock minigame project built with TypeScript and esbuild.

## Development

Requirements: Node.js 22+

```sh
npm install
npm run typecheck
npm run build
npm run package
```

The packaged add-on is written to `dist/packages/Duel.mcaddon`.

## In-game commands

- `/duel:join` — join the matchmaking queue.
- `/duel:leave` — leave the queue or current match.
- `/duel:status` — show the current queue or match state.
- `/duel:setup` — generate a simple two-lane test arena near the player.

When two players are queued, a five-second countdown begins. The first implementation covers queue management, countdown, match state, and disconnect handling.

## Match objective

`/duel:setup` builds a simple two-lane race arena near the player who runs it. The arena is a first-pass procedural test layout; it can be replaced with authored maps later. The finish line is visual for now and is not yet connected to automatic winner detection.

## GitHub Actions

Push to `main` or run the workflow manually. The workflow builds the add-on and uploads `Duel.mcaddon` as a workflow artifact.

## Runtime dependency

The behavior pack declares `@minecraft/server` 2.11.0. The package is externalized during bundling and is provided by Minecraft.
