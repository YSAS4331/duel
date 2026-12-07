export type WeaponType =
  | "wooden_sword" | "stone_sword" | "golden_sword" | "iron_sword" | "diamond_sword" | "netherite_sword"
  | "wooden_axe" | "stone_axe" | "golden_axe" | "iron_axe" | "diamond_axe" | "netherite_axe"
  | "bow" | "crossbow" | "trident" | "mace";

export type ArmorTier = "none" | "leather" | "chainmail" | "golden" | "iron" | "diamond" | "netherite";

export interface DuelConfig {
  weapon: WeaponType;
  armor: ArmorTier;
  shield: boolean;
  timeLimitMinutes: number;
}

export const DEFAULT_DUEL_CONFIG: DuelConfig = {
  weapon: "iron_sword",
  armor: "iron",
  shield: true,
  timeLimitMinutes: 5
};
