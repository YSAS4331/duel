// Pure combat rules for the practice Bot (no Minecraft imports).
import type { ArmorTier, BotDifficulty, WeaponType } from "../config/DuelConfig.js";

export interface BotProfile {
  speed: number;          // horizontal speed, blocks per tick
  reach: number;          // melee reach in blocks
  attackInterval: number; // ticks between melee attacks
  reaction: number;       // ticks before reacting to a raised shield
  critChance: number;     // chance to jump for a critical hit
  guardChance: number;    // chance to raise its shield between attacks
  strafe: number;         // 0..1 share of speed spent circling
  rangedInterval: number; // ticks between shots
  aimError: number;       // projectile uncertainty
  stagger: number;        // ticks it loses control after being hit
  comboLimit: number;     // quick hits taken before it breaks out of a combo
}

export const BOT_PROFILES: Record<BotDifficulty, BotProfile> = {
  easy:   { speed: 0.16, reach: 2.5, attackInterval: 24, reaction: 20, critChance: 0.1, guardChance: 0.1, strafe: 0,   rangedInterval: 50, aimError: 6, stagger: 10, comboLimit: 99 },
  normal: { speed: 0.21, reach: 2.8, attackInterval: 17, reaction: 12, critChance: 0.35, guardChance: 0.25, strafe: 0.35, rangedInterval: 36, aimError: 3, stagger: 8, comboLimit: 4 },
  hard:   { speed: 0.25, reach: 3.0, attackInterval: 13, reaction: 6,  critChance: 0.65, guardChance: 0.4,  strafe: 0.6,  rangedInterval: 28, aimError: 1.5, stagger: 5, comboLimit: 3 },
  expert: { speed: 0.28, reach: 3.0, attackInterval: 11, reaction: 3,  critChance: 0.9,  guardChance: 0.5,  strafe: 0.8,  rangedInterval: 23, aimError: 0.5, stagger: 3, comboLimit: 2 }
};

export const CRIT_MULTIPLIER = 1.5;
export const SHIELD_DISABLE_TICKS = 100;

const MELEE_DAMAGE: Record<WeaponType, number> = {
  wooden_sword: 5, stone_sword: 6, golden_sword: 5, iron_sword: 7, diamond_sword: 8, netherite_sword: 9,
  wooden_axe: 4, stone_axe: 5, golden_axe: 4, iron_axe: 6, diamond_axe: 7, netherite_axe: 8,
  bow: 1, crossbow: 1, trident: 9, mace: 6
};

export function meleeDamage(weapon: WeaponType, critical: boolean): number {
  return MELEE_DAMAGE[weapon] * (critical ? CRIT_MULTIPLIER : 1);
}

export function isAxe(typeId: string): boolean { return typeId.endsWith("_axe"); }

export function isRanged(weapon: WeaponType): boolean { return weapon === "bow" || weapon === "crossbow"; }

/** Axe both fighters carry for breaking guards, matching the tier of the main weapon. */
export function breakerAxe(weapon: WeaponType): WeaponType {
  if (isAxe(weapon)) return weapon;
  const tier = /^(wooden|stone|golden|iron|diamond|netherite)_sword$/.exec(weapon)?.[1] ?? "iron";
  return `${tier}_axe` as WeaponType;
}

// Hits closer together than this count as one combo.
export const COMBO_WINDOW_TICKS = 16;

const ARMOR_POINTS: Record<ArmorTier, number> = {
  none: 0, leather: 7, golden: 11, chainmail: 12, iron: 15, diamond: 20, netherite: 20
};

/** Bedrock armor removes 4% of attack damage per armor point. */
export function reduceByArmor(damage: number, armor: ArmorTier): number {
  return damage * (1 - ARMOR_POINTS[armor] * 0.04);
}

interface Flat { x: number; z: number }

/** True when `target` is within the front 180 degrees of someone at `from` looking along `view`. */
export function isFacing(from: Flat, view: Flat, target: Flat): boolean {
  return view.x * (target.x - from.x) + view.z * (target.z - from.z) > 0;
}
