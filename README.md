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

- `/duel:settings` — configure the weapon, armor, shield, Bot difficulty, and match time limit.
- `/duel:bot` — start a practice match against the Bot.
- `/duel:botremove` — cancel practice and remove the Bot.
- `/duel:join` — join the 1v1 matchmaking queue.
- `/duel:leave` — leave the queue or current match.
- `/duel:status` — show the current queue or match state.

When two players join, a five-second countdown starts. Both players are moved to a temporary arena beside the first queued player and receive the selected equipment. The match ends when a player dies, disconnects, or the time limit expires.

## Practice Bot

The Bot has the same equipment and health as the player. It jumps for critical hits, swaps to an axe to disable a raised shield (sneak) for 5 seconds, guards with its own shield (shown as `[GUARD]`; an axe hit breaks it), and uses arrows at range with a bow or crossbow. Difficulty (Easy / Normal / Hard / Expert) changes speed, reach, attack rate, reaction time, aim, and how often it crits and guards. Tuning values are in `src/systems/botLogic.ts`. On higher difficulties it jumps back and guards to break out of combos. The Bot does not eat food.

## Notes

This is an early playable prototype. The temporary arena uses the first player's current location; a configurable authored arena and lobby return points are planned next.

## GitHub Actions

Push to `main` or run the workflow manually. The workflow builds the add-on and uploads `Duel.mcaddon` as a workflow artifact.

## Runtime dependencies

The behavior pack uses `@minecraft/server` 2.11.0 and `@minecraft/server-ui` 2.0.0, provided by Minecraft at runtime.
