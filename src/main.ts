import { world } from "@minecraft/server";
import { registerCommands } from "./commands/registerCommands.js";
import { MatchManager } from "./managers/MatchManager.js";

const matches = new MatchManager();

matches.initialize();
registerCommands(matches);

world.afterEvents.worldLoad.subscribe(() => {
  world.sendMessage("§a[Duel] §fAdd-on initialized. Use /duel:join to enter the queue.");
});
