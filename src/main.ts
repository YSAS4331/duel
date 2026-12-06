import { world } from "@minecraft/server";
import { MatchManager } from "./managers/MatchManager.js";

const matches = new MatchManager();

matches.initialize();
world.sendMessage("§a[Duel] §fAdd-on initialized.");
