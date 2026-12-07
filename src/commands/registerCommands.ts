import {
  CommandPermissionLevel, CustomCommandStatus, type Player, system,
  type CustomCommandOrigin, type CustomCommandRegistry, type CustomCommandResult
} from "@minecraft/server";
import type { MatchManager } from "../managers/MatchManager.js";
import { showSettings } from "../ui/SettingsForm.js";

function playerFromOrigin(origin: CustomCommandOrigin): Player | undefined {
  const entity = origin.sourceEntity;
  return entity?.typeId === "minecraft:player" ? entity as Player : undefined;
}

function registerPlayerCommand(registry: CustomCommandRegistry, name: string, description: string, action: (player: Player) => void): void {
  registry.registerCommand({ name, description, permissionLevel: CommandPermissionLevel.Any, cheatsRequired: false }, (origin): CustomCommandResult => {
    const player = playerFromOrigin(origin);
    if (!player) return { status: CustomCommandStatus.Failure, message: "This command can only be used by a player." };
    system.run(() => { if (player.isValid) action(player); });
    return { status: CustomCommandStatus.Success };
  });
}

export function registerCommands(matches: MatchManager): void {
  system.beforeEvents.startup.subscribe((event) => {
    const registry = event.customCommandRegistry;
    registerPlayerCommand(registry, "duel:join", "Join the Duel queue.", (player) => matches.join(player));
    registerPlayerCommand(registry, "duel:leave", "Leave the queue or current match.", (player) => matches.leave(player));
    registerPlayerCommand(registry, "duel:status", "Show the current Duel status.", (player) => player.sendMessage(`§6[Duel] §f${matches.getStatus()}`));
    registerPlayerCommand(registry, "duel:settings", "Open Duel match settings.", (player) => {
      void showSettings(player, matches.getConfig(), (config) => matches.updateConfig(config));
    });
    registerPlayerCommand(registry, "duel:bot", "Start a Survival practice match against a Bot.", (player) => matches.startBotMatch(player));
    registerPlayerCommand(registry, "duel:botremove", "Remove your sparring bot.", (player) => matches.removeBots(player));
  });
}
