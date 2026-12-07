import {
  CommandPermissionLevel,
  CustomCommandStatus,
  type Player,
  system,
  type CustomCommandOrigin,
  type CustomCommandRegistry,
  type CustomCommandResult
} from "@minecraft/server";
import type { MatchManager } from "../managers/MatchManager.js";
import type { ArenaBuilder } from "../managers/ArenaBuilder.js";

function playerFromOrigin(origin: CustomCommandOrigin): Player | undefined {
  const entity = origin.sourceEntity;
  if (!entity || entity.typeId !== "minecraft:player") return undefined;
  return entity as Player;
}

function registerPlayerCommand(
  registry: CustomCommandRegistry,
  name: string,
  description: string,
  action: (player: Player) => void
): void {
  registry.registerCommand(
    {
      name,
      description,
      permissionLevel: CommandPermissionLevel.Any,
      cheatsRequired: false
    },
    (origin): CustomCommandResult => {
      const player = playerFromOrigin(origin);
      if (!player) {
        return {
          status: CustomCommandStatus.Failure,
          message: "This command can only be used by a player."
        };
      }

      system.run(() => {
        if (player.isValid) action(player);
      });

      return { status: CustomCommandStatus.Success };
    }
  );
}

export function registerCommands(matches: MatchManager, arena: ArenaBuilder): void {
  system.beforeEvents.startup.subscribe((event) => {
    const registry = event.customCommandRegistry;

    registerPlayerCommand(registry, "duel:join", "Join the Duel queue.", (player) => {
      matches.join(player);
    });

    registerPlayerCommand(registry, "duel:leave", "Leave the queue or current match.", (player) => {
      matches.leave(player);
    });

    registerPlayerCommand(registry, "duel:setup", "Build the Duel test arena near you.", (player) => {
      try {
        arena.build(player);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        player.sendMessage(`§c[Duel] §fCould not build arena: ${message}`);
      }
    });

    registerPlayerCommand(registry, "duel:status", "Show the current Duel status.", (player) => {
      player.sendMessage(`§6[Duel] §f${matches.getStatus()}`);
    });
  });
}
