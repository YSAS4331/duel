export type WeaponType =
  | "wooden_sword" | "stone_sword" | "golden_sword" | "iron_sword" | "diamond_sword" | "netherite_sword"
  | "wooden_axe" | "stone_axe" | "golden_axe" | "iron_axe" | "diamond_axe" | "netherite_axe"
  | "bow" | "crossbow" | "trident" | "mace";

export type ArmorTier = "none" | "leather" | "chainmail" | "golden" | "iron" | "diamond" | "netherite";

export type BotDifficulty = "easy" | "normal" | "hard" | "expert";

export interface DuelConfig {
  weapon: WeaponType;
  armor: ArmorTier;
  shield: boolean;
  difficulty: BotDifficulty;
  timeLimitMinutes: number;
}

export const DEFAULT_DUEL_CONFIG: DuelConfig = {
  weapon: "iron_sword",
  armor: "iron",
  shield: true,
  difficulty: "normal",
  timeLimitMinutes: 5
};
