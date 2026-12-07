import { type Player, type Vector3 } from "@minecraft/server";

export interface ArenaLayout {
  origin: Vector3;
  finish: Vector3;
}

/**
 * Builds a compact, non-combat race arena around the command user's position.
 * The arena is intentionally simple so it can be regenerated during testing.
 */
export class ArenaBuilder {
  build(player: Player): ArenaLayout {
    const dimension = player.dimension;
    const baseY = Math.floor(player.location.y) - 1;
    const origin = {
      x: Math.floor(player.location.x) + 4,
      y: baseY,
      z: Math.floor(player.location.z) + 4
    };

    const width = 13;
    const length = 29;

    // Clear a safe volume above the build area, then lay the floor.
    for (let x = -1; x <= width; x += 1) {
      for (let z = -1; z <= length; z += 1) {
        for (let y = 1; y <= 7; y += 1) {
          dimension.setBlockType(
            { x: origin.x + x, y: origin.y + y, z: origin.z + z },
            "minecraft:air"
          );
        }
      }
    }

    for (let x = 0; x < width; x += 1) {
      for (let z = 0; z < length; z += 1) {
        const edge = x === 0 || x === width - 1 || z === 0 || z === length - 1;
        dimension.setBlockType(
          { x: origin.x + x, y: origin.y, z: origin.z + z },
          edge ? "minecraft:polished_andesite" : "minecraft:smooth_stone"
        );
      }
    }

    // Two visually distinct lanes, with a center divider.
    for (let z = 1; z < length - 1; z += 1) {
      dimension.setBlockType(
        { x: origin.x + 6, y: origin.y + 1, z: origin.z + z },
        "minecraft:quartz_block"
      );
      dimension.setBlockType(
        { x: origin.x + 2, y: origin.y + 1, z: origin.z + z },
        "minecraft:light_blue_concrete"
      );
      dimension.setBlockType(
        { x: origin.x + 10, y: origin.y + 1, z: origin.z + z },
        "minecraft:orange_concrete"
      );
    }

    // Start and finish markings.
    for (let x = 1; x < width - 1; x += 1) {
      dimension.setBlockType(
        { x: origin.x + x, y: origin.y + 1, z: origin.z + 1 },
        "minecraft:sea_lantern"
      );
      dimension.setBlockType(
        { x: origin.x + x, y: origin.y + 1, z: origin.z + length - 2 },
        "minecraft:gold_block"
      );
    }

    // Low side rails keep the route visually clear.
    for (let z = 0; z < length; z += 1) {
      dimension.setBlockType(
        { x: origin.x, y: origin.y + 1, z: origin.z + z },
        "minecraft:glass"
      );
      dimension.setBlockType(
        { x: origin.x + width - 1, y: origin.y + 1, z: origin.z + z },
        "minecraft:glass"
      );
    }

    const finish = {
      x: origin.x + 6,
      y: origin.y + 1,
      z: origin.z + length - 2
    };

    player.sendMessage("§a[Duel] §fTest arena built around your position.");
    player.sendMessage("§7Two colored lanes and a marked finish line are ready.");

    return { origin, finish };
  }
}
