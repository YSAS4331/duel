import {
  EntityDamageCause, EquipmentSlot, system, world,
  type Entity, type ItemStack, type Player, type Vector3
} from "@minecraft/server";
import type { DuelConfig, WeaponType } from "../config/DuelConfig.js";
import {
  BOT_PROFILES, COMBO_WINDOW_TICKS, SHIELD_DISABLE_TICKS, reduceByArmor, breakerAxe, isAxe, isFacing, isRanged, meleeDamage, type BotProfile
} from "./botLogic.js";

const BOT_NAME = "§cDuel Bot";
const GUARD_TICKS = 25;

/**
 * Drives the practice Bot every tick: movement, melee, critical hits,
 * axe swaps against shields, its own guard and ranged attacks.
 */
export class BotBrain {
  private readonly profile: BotProfile;
  private runId: number | undefined;
  private hurtSubscription: ((event: any) => void) | undefined;

  private tick = 0;
  private held: WeaponType;
  private nextAttack = 20;
  private nextShot = 30;
  private blockSeenAt: number | undefined;
  private critJumpAt: number | undefined;
  private guardUntil = 0;
  private shieldDownUntil = 0;
  private knockedUntil = 0;
  private strafeSign = 1;
  private comboHits = 0;
  private lastHurtAt = 0;

  private playerShield: ItemStack | undefined;
  private playerShieldBackAt = 0;

  constructor(
    private readonly bot: Entity,
    private readonly player: Player,
    private readonly config: DuelConfig,
    private readonly center: Vector3,
    private readonly arenaRadius: number
  ) {
    this.profile = BOT_PROFILES[config.difficulty];
    this.held = config.weapon;
  }

  start(): void {
    this.hurtSubscription = world.beforeEvents.entityHurt.subscribe((event) => {
      if (!this.bot.isValid || event.hurtEntity.id !== this.bot.id) return;
      const attacker = event.damageSource.damagingEntity;
      if (this.isGuarding() && attacker?.isValid &&
          isFacing(this.bot.location, this.bot.getViewDirection(), attacker.location)) {
        event.cancel = true;
        // World changes are not allowed inside a before event.
        system.run(() => this.onBotBlocked(attacker));
        return;
      }
      this.knockedUntil = this.tick + this.profile.stagger; // let knockback play out
      if (attacker?.id !== this.player.id) return;
      this.comboHits = this.tick - this.lastHurtAt <= COMBO_WINDOW_TICKS ? this.comboHits + 1 : 1;
      this.lastHurtAt = this.tick;
      if (this.comboHits >= this.profile.comboLimit) {
        this.comboHits = 0;
        system.runTimeout(() => this.breakCombo(), 1);
      }
    });
    this.showShield(this.config.shield ? 1 : 0);
    this.runId = system.runInterval(() => {
      try { this.update(); } catch (error) { console.warn(`[Duel] Bot AI error: ${String(error)}`); }
    }, 1);
  }

  stop(): void {
    if (this.runId !== undefined) system.clearRun(this.runId);
    if (this.hurtSubscription) world.beforeEvents.entityHurt.unsubscribe(this.hurtSubscription);
    this.runId = undefined;
    this.hurtSubscription = undefined;
    this.restorePlayerShield();
  }

  private update(): void {
    const { bot, player } = this;
    if (!bot.isValid || !player.isValid) return;
    this.tick++;

    if (this.playerShield && this.tick >= this.playerShieldBackAt) this.restorePlayerShield();
    if (this.shieldDownUntil && this.tick >= this.shieldDownUntil) {
      this.shieldDownUntil = 0;
      this.showShield(1);
    }
    if (this.guardUntil && this.tick >= this.guardUntil) this.lowerGuard();

    const dx = player.location.x - bot.location.x;
    const dz = player.location.z - bot.location.z;
    const distance = Math.hypot(dx, dz);
    this.lookAt(dx, dz, distance);

    const blocking = this.playerIsBlocking();
    if (!blocking) this.blockSeenAt = undefined;
    else this.blockSeenAt ??= this.tick;
    const breaking = this.blockSeenAt !== undefined && this.tick - this.blockSeenAt >= this.profile.reaction;

    const ranged = isRanged(this.config.weapon) && distance > 4.5;
    // Swap to the axe to break a guard; ranged users also use it up close.
    let wanted = this.config.weapon;
    if ((breaking && distance < 5) || (isRanged(this.config.weapon) && !ranged)) wanted = breakerAxe(this.config.weapon);
    if (wanted !== this.held) {
      this.held = wanted;
      this.equip("slot.weapon.mainhand", wanted);
      this.nextAttack = Math.max(this.nextAttack, this.tick + 2);
      if (breaking) this.lowerGuard();
    }

    this.move(dx, dz, distance, ranged);

    if (this.isGuarding()) return;
    if (ranged) this.shoot(distance);
    else this.melee(distance, breaking);
  }

  private move(dx: number, dz: number, distance: number, ranged: boolean): void {
    if (this.tick < this.knockedUntil || distance < 0.01) return;
    const { bot, profile } = this;
    const fx = dx / distance;
    const fz = dz / distance;
    if (this.tick % 30 === 0 && Math.random() < 0.5) this.strafeSign *= -1;

    let forward = 1;
    if (ranged) forward = distance > 10 ? 1 : distance < 7 ? -1 : 0;
    else if (distance < 1.8) forward = -0.4;
    const side = distance < 6 || ranged ? profile.strafe * this.strafeSign : 0;

    let mx = fx * forward - fz * side;
    let mz = fz * forward + fx * side;

    // Stay inside the particle boundary.
    const cx = this.center.x - bot.location.x;
    const cz = this.center.z - bot.location.z;
    const fromCenter = Math.hypot(cx, cz);
    if (fromCenter > this.arenaRadius - 1.5) { mx = cx / fromCenter; mz = cz / fromCenter; }

    const length = Math.hypot(mx, mz);
    const speed = profile.speed * (this.isGuarding() ? 0.4 : 1);
    const tx = length > 0 ? (mx / Math.max(1, length)) * speed : 0;
    const tz = length > 0 ? (mz / Math.max(1, length)) * speed : 0;
    const velocity = bot.getVelocity();
    const grip = bot.isOnGround ? 0.8 : 0.15;
    bot.applyImpulse({ x: (tx - velocity.x) * grip, y: 0, z: (tz - velocity.z) * grip });

    // Hop over one-block obstacles.
    if (bot.isOnGround && length > 0 && this.tick % 5 === 0) {
      const ahead = bot.dimension.getBlock({
        x: bot.location.x + (mx / length) * 0.8,
        y: bot.location.y + 0.2,
        z: bot.location.z + (mz / length) * 0.8
      });
      if (ahead && !ahead.isAir && !ahead.isLiquid) this.jump();
    }
  }

  private melee(distance: number, breaking: boolean): void {
    const { bot, player, profile } = this;
    const heightGap = Math.abs(player.location.y - bot.location.y);

    if (this.critJumpAt !== undefined) {
      // A critical hit needs the attacker to be airborne and falling.
      const falling = !bot.isOnGround && bot.getVelocity().y < -0.05;
      if (falling && distance <= profile.reach && heightGap < 2) {
        this.critJumpAt = undefined;
        this.hit(true);
      } else if (this.tick - this.critJumpAt > 16 || (bot.isOnGround && this.tick - this.critJumpAt > 4)) {
        this.critJumpAt = undefined;
      }
      return;
    }

    if (this.tick < this.nextAttack) return;
    // Jump slightly early so the Bot is falling when it arrives.
    if (!breaking && bot.isOnGround && distance <= profile.reach + 0.8 && Math.random() < profile.critChance) {
      this.jump();
      this.critJumpAt = this.tick;
      return;
    }
    if (distance <= profile.reach && heightGap < 2) this.hit(false);
  }

  private hit(critical: boolean): void {
    const { bot, player, profile } = this;
    this.nextAttack = this.tick + profile.attackInterval;
    const dimension = bot.dimension;

    if (this.playerIsBlocking()) {
      dimension.playSound("item.shield.block", player.location);
      if (isAxe(this.held)) this.disablePlayerShield();
    } else {
      // Script damage was getting through armor, so reduce it here and
      // use a cause that the game does not reduce a second time.
      const damaged = player.applyDamage(reduceByArmor(meleeDamage(this.held, critical), this.config.armor), {
        cause: EntityDamageCause.override,
        damagingEntity: bot
      });
      if (!damaged) return;
      const dx = player.location.x - bot.location.x;
      const dz = player.location.z - bot.location.z;
      const length = Math.hypot(dx, dz) || 1;
      player.applyKnockback({ x: (dx / length) * 0.5, z: (dz / length) * 0.5 }, 0.35);
      if (critical) {
        dimension.spawnParticle("minecraft:critical_hit_emitter", { ...player.location, y: player.location.y + 1 });
      }
    }

    // Cover up while the next attack recharges.
    if (this.config.shield && !this.shieldDownUntil && !isAxe(this.held) && Math.random() < profile.guardChance) {
      this.raiseGuard();
    }
  }

  private shoot(distance: number): void {
    if (this.tick < this.nextShot) return;
    this.nextShot = this.tick + this.profile.rangedInterval;
    const { bot, player } = this;
    const from = bot.getHeadLocation();
    const to = player.getHeadLocation();
    const speed = 2.2;
    const time = distance / speed;
    const direction = {
      x: to.x - from.x,
      y: to.y - 0.3 - from.y + 0.025 * time * time, // compensate for gravity
      z: to.z - from.z
    };
    const length = Math.hypot(direction.x, direction.y, direction.z) || 1;
    const unit = { x: direction.x / length, y: direction.y / length, z: direction.z / length };
    const arrow = bot.dimension.spawnEntity("minecraft:arrow", {
      x: from.x + unit.x, y: from.y + unit.y, z: from.z + unit.z
    });
    const projectile = arrow.getComponent("minecraft:projectile");
    if (!projectile) return;
    projectile.owner = bot;
    projectile.shoot({ x: unit.x * speed, y: unit.y * speed, z: unit.z * speed }, { uncertainty: this.profile.aimError });
    bot.dimension.playSound("random.bow", from);
  }

  /** On Bedrock a shield is raised while sneaking, and only covers the front. */
  private playerIsBlocking(): boolean {
    const { player, bot } = this;
    if (!player.isSneaking) return false;
    const equippable = player.getComponent("minecraft:equippable");
    const hasShield = [EquipmentSlot.Offhand, EquipmentSlot.Mainhand]
      .some((slot) => equippable?.getEquipment(slot)?.typeId === "minecraft:shield");
    return hasShield && isFacing(player.location, player.getViewDirection(), bot.location);
  }

  /** Take the shield away for five seconds, so it cannot block at all. */
  private disablePlayerShield(): void {
    const equippable = this.player.getComponent("minecraft:equippable");
    if (!equippable) return;
    for (const slot of [EquipmentSlot.Offhand, EquipmentSlot.Mainhand]) {
      const item = equippable.getEquipment(slot);
      if (item?.typeId !== "minecraft:shield") continue;
      this.playerShield = item;
      this.playerShieldBackAt = this.tick + SHIELD_DISABLE_TICKS;
      equippable.setEquipment(slot, undefined);
      this.blockSeenAt = undefined;
      this.player.dimension.playSound("random.break", this.player.location);
      this.player.sendMessage("§c[Duel] §fYour shield was disabled for 5 seconds!");
      return;
    }
  }

  private restorePlayerShield(): void {
    const shield = this.playerShield;
    if (!shield || !this.player.isValid) return;
    const equippable = this.player.getComponent("minecraft:equippable");
    if (!equippable) return;
    if (!equippable.getEquipment(EquipmentSlot.Offhand)) equippable.setEquipment(EquipmentSlot.Offhand, shield);
    else this.player.getComponent("minecraft:inventory")?.container.addItem(shield);
    this.playerShield = undefined;
  }

  private isGuarding(): boolean { return this.guardUntil > this.tick; }

  /** Jump back out of reach and, if it can, cover with the shield. */
  private breakCombo(): void {
    const { bot, player } = this;
    if (!bot.isValid || !player.isValid || this.runId === undefined) return;
    const dx = bot.location.x - player.location.x;
    const dz = bot.location.z - player.location.z;
    const length = Math.hypot(dx, dz) || 1;
    bot.applyImpulse({ x: (dx / length) * 0.5, y: 0.2, z: (dz / length) * 0.5 });
    this.knockedUntil = this.tick + 6;
    this.critJumpAt = undefined;
    if (this.config.shield && !this.shieldDownUntil) this.raiseGuard(12);
  }

  private raiseGuard(ticks = GUARD_TICKS): void {
    this.guardUntil = this.tick + ticks;
    this.showShield(2);
    this.bot.isSneaking = true;
    this.bot.nameTag = `${BOT_NAME} §b[GUARD]`;
  }

  private lowerGuard(): void {
    this.guardUntil = 0;
    if (!this.bot.isValid) return;
    this.bot.isSneaking = false;
    if (this.config.shield && !this.shieldDownUntil) this.showShield(1);
    this.bot.nameTag = BOT_NAME;
  }

  private onBotBlocked(attacker: Entity): void {
    if (!this.bot.isValid || !attacker.isValid) return;
    this.bot.dimension.playSound("item.shield.block", this.bot.location);
    const weapon = attacker.getComponent("minecraft:equippable")?.getEquipment(EquipmentSlot.Mainhand);
    if (!weapon || !isAxe(weapon.typeId)) return;
    this.lowerGuard();
    this.shieldDownUntil = this.tick + SHIELD_DISABLE_TICKS;
    this.showShield(0);
    this.bot.dimension.playSound("random.break", this.bot.location);
    this.player.sendMessage("§a[Duel] §fYou broke the Bot's guard!");
  }

  /** 0 = no shield, 1 = carried, 2 = guarding. Drawn by the resource pack. */
  private showShield(state: 0 | 1 | 2): void { this.bot.setProperty("duel:shield", state); }

  private jump(): void { this.bot.applyImpulse({ x: 0, y: 0.42, z: 0 }); }

  private lookAt(dx: number, dz: number, distance: number): void {
    if (distance < 0.01) return;
    this.bot.setRotation({ x: 0, y: (Math.atan2(-dx, dz) * 180) / Math.PI });
  }

  private equip(slot: string, item: string): void {
    this.bot.runCommand(`replaceitem entity @s ${slot} 0 minecraft:${item}`);
  }
}
