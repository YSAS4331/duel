# Duel

A configurable 1v1 PvP minigame for Minecraft Bedrock Edition, built with TypeScript and esbuild.

## Build

Requirements: Node.js 22+

```sh
npm install
npm run typecheck
npm run build
npm run package
```

The packaged add-on is written to `dist/packages/Duel.mcaddon`.

## In-game commands

- `/duel:settings` — configure the weapon, armor, and match time limit.
- `/duel:join` — join the 1v1 matchmaking queue.
- `/duel:leave` — leave the queue or current match.
- `/duel:status` — show the current queue or match state.

When two players join, a five-second countdown starts. Both players are moved to a temporary arena beside the first queued player and receive the selected equipment. The match ends when a player dies, disconnects, or the time limit expires.

## Notes

This is an early playable prototype. The temporary arena uses the first player's current location; a configurable authored arena and lobby return points are planned next.

## GitHub Actions

Push to `main` or run the workflow manually. The workflow builds the add-on and uploads `Duel.mcaddon` as a workflow artifact.

## Runtime dependencies

The behavior pack uses `@minecraft/server` 2.11.0 and `@minecraft/server-ui` 2.0.0, provided by Minecraft at runtime.
