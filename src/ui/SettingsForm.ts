import type { Player } from "@minecraft/server";
import { ModalFormData } from "@minecraft/server-ui";
import type { DuelConfig, WeaponTier, ArmorTier } from "../config/DuelConfig.js";

const weapons: WeaponTier[] = ["wooden", "stone", "iron", "diamond"];
const armors: ArmorTier[] = ["none", "leather", "chainmail", "iron", "diamond"];

export async function showSettings(player: Player, current: DuelConfig, save: (config: DuelConfig) => void): Promise<void> {
  try {
    const response = await new ModalFormData()
      .title("Duel Settings")
      .dropdown("Weapon", ["Wooden Sword", "Stone Sword", "Iron Sword", "Diamond Sword"], {
        defaultValueIndex: weapons.indexOf(current.weapon)
      })
      .dropdown("Armor", ["None", "Leather", "Chainmail", "Iron", "Diamond"], {
        defaultValueIndex: armors.indexOf(current.armor)
      })
      .slider("Time limit (minutes)", 1, 15, {
        valueStep: 1,
        defaultValue: current.timeLimitMinutes
      })
      .show(player);

    if (response.canceled || !response.formValues) return;
    const [weaponIndex, armorIndex, timeLimit] = response.formValues;
    if (typeof weaponIndex !== "number" || typeof armorIndex !== "number" || typeof timeLimit !== "number") return;

    save({
      weapon: weapons[weaponIndex] ?? "iron",
      armor: armors[armorIndex] ?? "iron",
      timeLimitMinutes: timeLimit
    });
    player.sendMessage("§a[Duel] §fSettings saved.");
  } catch (error) {
    player.sendMessage(`§c[Duel] §fCould not open settings: ${error instanceof Error ? error.message : String(error)}`);
  }
}
