import type { Player } from "@minecraft/server";
import { ModalFormData } from "@minecraft/server-ui";
import type { DuelConfig, WeaponType, ArmorTier, BotDifficulty } from "../config/DuelConfig.js";

const weapons: { id: WeaponType; label: string }[] = [
  { id: "wooden_sword", label: "Wooden Sword" },
  { id: "stone_sword", label: "Stone Sword" },
  { id: "golden_sword", label: "Golden Sword" },
  { id: "iron_sword", label: "Iron Sword" },
  { id: "diamond_sword", label: "Diamond Sword" },
  { id: "netherite_sword", label: "Netherite Sword" },
  { id: "wooden_axe", label: "Wooden Axe" },
  { id: "stone_axe", label: "Stone Axe" },
  { id: "golden_axe", label: "Golden Axe" },
  { id: "iron_axe", label: "Iron Axe" },
  { id: "diamond_axe", label: "Diamond Axe" },
  { id: "netherite_axe", label: "Netherite Axe" },
  { id: "bow", label: "Bow" },
  { id: "crossbow", label: "Crossbow" },
  { id: "trident", label: "Trident" },
  { id: "mace", label: "Mace" }
];

const armors: { id: ArmorTier; label: string }[] = [
  { id: "none", label: "None" },
  { id: "leather", label: "Leather" },
  { id: "chainmail", label: "Chainmail" },
  { id: "golden", label: "Golden" },
  { id: "iron", label: "Iron" },
  { id: "diamond", label: "Diamond" },
  { id: "netherite", label: "Netherite" }
];

const difficulties: { id: BotDifficulty; label: string }[] = [
  { id: "easy", label: "Easy" },
  { id: "normal", label: "Normal" },
  { id: "hard", label: "Hard" },
  { id: "expert", label: "Expert" }
];

export async function showSettings(player: Player, current: DuelConfig, save: (config: DuelConfig) => void): Promise<void> {
  try {
    const response = await new ModalFormData()
      .title("Duel Settings")
      .dropdown("Weapon", weapons.map((weapon) => weapon.label), {
        defaultValueIndex: Math.max(0, weapons.findIndex((weapon) => weapon.id === current.weapon))
      })
      .dropdown("Armor", armors.map((armor) => armor.label), {
        defaultValueIndex: Math.max(0, armors.findIndex((armor) => armor.id === current.armor))
      })
      .toggle("Shield", { defaultValue: current.shield })
      .dropdown("Bot difficulty", difficulties.map((difficulty) => difficulty.label), {
        defaultValueIndex: Math.max(0, difficulties.findIndex((difficulty) => difficulty.id === current.difficulty))
      })
      .slider("Time limit (minutes)", 1, 15, {
        valueStep: 1,
        defaultValue: current.timeLimitMinutes
      })
      .show(player);

    if (response.canceled || !response.formValues) return;
    const [weaponIndex, armorIndex, shield, difficultyIndex, timeLimit] = response.formValues;
    if (typeof weaponIndex !== "number" || typeof armorIndex !== "number" ||
        typeof shield !== "boolean" || typeof difficultyIndex !== "number" || typeof timeLimit !== "number") return;

    save({
      weapon: weapons[weaponIndex]?.id ?? "iron_sword",
      armor: armors[armorIndex]?.id ?? "iron",
      shield,
      difficulty: difficulties[difficultyIndex]?.id ?? "normal",
      timeLimitMinutes: timeLimit
    });
    player.sendMessage("§a[Duel] §fSettings saved.");
  } catch (error) {
    player.sendMessage(`§c[Duel] §fCould not open settings: ${error instanceof Error ? error.message : String(error)}`);
  }
}
