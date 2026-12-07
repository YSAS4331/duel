export type WeaponTier = "wooden" | "stone" | "iron" | "diamond";
export type ArmorTier = "none" | "leather" | "chainmail" | "iron" | "diamond";

export interface DuelConfig {
  weapon: WeaponTier;
  armor: ArmorTier;
  timeLimitMinutes: number;
}

export const DEFAULT_DUEL_CONFIG: DuelConfig = {
  weapon: "iron",
  armor: "iron",
  timeLimitMinutes: 5
};
