import { world } from "@minecraft/server";
import { registerCommands } from "./commands/registerCommands.js";
import { MatchManager } from "./managers/MatchManager.js";
import { ArenaBuilder } from "./managers/ArenaBuilder.js";

const matches = new MatchManager();
const arena = new ArenaBuilder();

matches.initialize();
registerCommands(matches, arena);

world.afterEvents.worldLoad.subscribe(() => {
  world.sendMessage("§a[Duel] §fAdd-on initialized. Use /duel:join to enter the queue.");
});
