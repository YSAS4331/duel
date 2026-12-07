import { world } from "@minecraft/server";
import { registerCommands } from "./commands/registerCommands.js";
import { MatchManager } from "./managers/MatchManager.js";

const matches = new MatchManager();
matches.initialize();
registerCommands(matches);

world.afterEvents.worldLoad.subscribe(() => {
  world.sendMessage("§a[Duel] §fPvP ready. Use /duel:settings, then /duel:join.");
});
