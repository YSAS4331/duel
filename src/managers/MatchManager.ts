import { GameMode, system, world, type Entity, type Player, type Vector3 } from "@minecraft/server";
import { DEFAULT_DUEL_CONFIG, type DuelConfig } from "../config/DuelConfig.js";
import { BotBrain } from "../systems/BotBrain.js";
import { breakerAxe } from "../systems/botLogic.js";

type MatchPhase = "countdown" | "playing" | "result";
interface ActiveMatch {
  players: Player[];
  bot?: Entity;
  brain?: BotBrain;
  practice: boolean;
  phase: MatchPhase;
  countdown: number;
  center?: Vector3;
  dimension?: Player["dimension"];
  outsideTicks: Map<string, number>;
  tickId?: number;
  elapsedTicks: number;
}

const ARENA_RADIUS = 12;
const OUT_OF_BOUNDS_GRACE_TICKS = 100;

export class MatchManager {
  private readonly queue: Player[] = [];
  private readonly bots = new Map<string, Entity>();
  private readonly originalGameModes = new Map<string, GameMode>();
  private match: ActiveMatch | undefined;
  private config: DuelConfig = { ...DEFAULT_DUEL_CONFIG };

  initialize(): void {
    world.afterEvents.playerLeave.subscribe(({ playerId }) => this.handlePlayerLeave(playerId));
    world.afterEvents.entityDie.subscribe(({ deadEntity }) => {
      const match = this.match;
      if (!match || match.phase !== "playing") return;

      if (deadEntity.typeId === "minecraft:player") {
        const loser = deadEntity as Player;
        if (!match.players.some((p) => p.id === loser.id)) return;
        if (match.bot?.isValid) {
          this.finishMatch(match, undefined, "you were defeated by the bot");
        } else {
          const winner = match.players.find((p) => p.id !== loser.id);
          if (winner) this.finishMatch(match, winner, "opponent defeated");
        }
        return;
      }

      if (match.bot && deadEntity.id === match.bot.id) {
        const winner = match.players[0];
        if (winner) this.finishMatch(match, winner, "bot defeated");
      }
    });
  }

  startBotMatch(player: Player): void {
    if (this.match || this.queue.some((p) => p.id === player.id)) {
      player.sendMessage("§e[Duel] §fFinish your current match or leave the queue first.");
      return;
    }
    const match: ActiveMatch = {
      players: [player],
      practice: true,
      phase: "countdown",
      countdown: 5,
      outsideTicks: new Map(),
      elapsedTicks: 0
    };
    this.match = match;
    player.sendMessage("§e[Duel] §fPractice match starting: You vs Duel Bot.");
    this.countdownStep(match);
  }

  removeBots(player: Player): void {
    const match = this.match;
    if (match?.practice && match.players.some((p) => p.id === player.id)) {
      this.finishMatch(match, undefined, "practice cancelled");
      player.sendMessage("§e[Duel] §fPractice match cancelled.");
      return;
    }
    const bot = this.bots.get(player.id);
    if (bot?.isValid) bot.remove();
    this.bots.delete(player.id);
    player.sendMessage("§e[Duel] §fYour Bot was removed.");
  }

  getConfig(): DuelConfig { return { ...this.config }; }
  updateConfig(config: DuelConfig): void { this.config = { ...config }; }

  join(player: Player): void {
    if (!this.isOnline(player)) return;
    if (this.match?.players.some((p) => p.id === player.id)) { player.sendMessage("§e[Duel] §fYou are already in a match."); return; }
    if (this.queue.some((p) => p.id === player.id)) { player.sendMessage("§e[Duel] §fYou are already in the queue."); return; }
    this.queue.push(player);
    player.sendMessage(`§a[Duel] §fJoined queue. Position: ${this.queue.length}`);
    this.announceQueue();
    this.tryStartCountdown();
  }

  leave(player: Player): void {
    const index = this.queue.findIndex((p) => p.id === player.id);
    if (index !== -1) { this.queue.splice(index, 1); player.sendMessage("§e[Duel] §fYou left the queue."); this.announceQueue(); return; }
    const match = this.match;
    if (!match || !match.players.some((p) => p.id === player.id)) { player.sendMessage("§e[Duel] §fYou are not queued or in a match."); return; }
    if (match.practice) {
      this.finishMatch(match, undefined, "practice cancelled");
      player.sendMessage("§e[Duel] §fPractice match cancelled.");
      return;
    }
    const opponent = match.players.find((p) => p.id !== player.id);
    if (opponent) this.finishMatch(match, opponent, "opponent left");
  }

  getStatus(): string {
    const match = this.match;
    if (match?.phase === "countdown") return match.practice ? "Practice match starting: You vs Duel Bot" : `Starting: ${match.players.map((p) => p.name).join(" vs ")}`;
    if (match?.phase === "playing") {
      const names = match.practice ? `${match.players[0]?.name ?? "Player"} vs Duel Bot` : match.players.map((p) => p.name).join(" vs ");
      const remaining = Math.max(0, this.config.timeLimitMinutes * 60 - Math.floor(match.elapsedTicks / 20));
      return `Playing: ${names} | Time left: ${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, "0")} | Arena radius: ${ARENA_RADIUS} blocks`;
    }
    return `Waiting for players. Queue: ${this.queue.length}`;
  }

  private tryStartCountdown(): void {
    if (this.match) return;
    while (this.queue.length && !this.isOnline(this.queue[0]!)) this.queue.shift();
    if (this.queue.length < 2) return;
    const first = this.queue.shift()!;
    const second = this.queue.shift()!;
    const match: ActiveMatch = { players: [first, second], practice: false, phase: "countdown", countdown: 5, outsideTicks: new Map(), elapsedTicks: 0 };
    this.match = match;
    this.countdownStep(match);
  }

  private countdownStep(match: ActiveMatch): void {
    if (this.match !== match || match.phase !== "countdown") return;
    if (match.players.some((p) => !this.isOnline(p))) {
      this.match = undefined;
      for (const p of match.players) if (this.isOnline(p)) this.queue.unshift(p);
      this.tryStartCountdown();
      return;
    }
    if (match.countdown > 0) {
      this.announceToMatch(match, `Starting in ${match.countdown}...`);
      match.countdown--;
      system.runTimeout(() => this.countdownStep(match), 20);
      return;
    }

    const first = match.players[0]!;
    const origin = first.location;
    const dimension = first.dimension;
    match.center = { x: origin.x, y: origin.y, z: origin.z };
    match.dimension = dimension;

    if (match.practice) {
      const bot = dimension.spawnEntity("duel:bot", { x: origin.x + 3, y: origin.y, z: origin.z });
      bot.nameTag = "§cDuel Bot";
      bot.addTag("duel_sparring_bot");
      match.bot = bot;
      this.prepareBot(bot);
      this.bots.set(first.id, bot);
      match.brain = new BotBrain(bot, first, { ...this.config }, match.center, ARENA_RADIUS);
      first.teleport({ x: origin.x - 3, y: origin.y, z: origin.z }, { dimension });
    } else {
      const second = match.players[1]!;
      first.teleport({ x: origin.x - 3, y: origin.y, z: origin.z }, { dimension });
      second.teleport({ x: origin.x + 3, y: origin.y, z: origin.z }, { dimension });
    }

    for (const player of match.players) this.preparePlayer(player);
    match.phase = "playing";
    match.brain?.start();
    this.announceToMatch(match, "§aFight! §fYou are in Survival mode. Stay inside the particle boundary.");
    this.announceToMatch(match, `§eArena radius: ${ARENA_RADIUS} blocks. Leaving it for 5 seconds means defeat.`);
    match.tickId = system.runInterval(() => this.tickMatch(match), 10);
  }

  private prepareBot(bot: Entity): void {
    const weapon = this.config.weapon;
    try {
      bot.runCommand(`replaceitem entity @s slot.weapon.mainhand 0 minecraft:${weapon}`);
      if (this.config.shield) bot.runCommand("replaceitem entity @s slot.weapon.offhand 0 minecraft:shield");
      if (this.config.armor !== "none") {
        bot.runCommand(`replaceitem entity @s slot.armor.head 0 minecraft:${this.config.armor}_helmet`);
        bot.runCommand(`replaceitem entity @s slot.armor.chest 0 minecraft:${this.config.armor}_chestplate`);
        bot.runCommand(`replaceitem entity @s slot.armor.legs 0 minecraft:${this.config.armor}_leggings`);
        bot.runCommand(`replaceitem entity @s slot.armor.feet 0 minecraft:${this.config.armor}_boots`);
      }
    } catch (error) {
      world.sendMessage(`§c[Duel] Bot equipment setup failed: ${String(error)}`);
    }
  }

  private preparePlayer(player: Player): void {
    if (!this.originalGameModes.has(player.id)) this.originalGameModes.set(player.id, player.getGameMode());
    player.setGameMode(GameMode.Survival);
    player.runCommand("clear @s");
    player.runCommand(`give @s minecraft:${this.config.weapon}`);
    if (this.config.shield) player.runCommand("replaceitem entity @s slot.weapon.offhand 0 minecraft:shield");
    // Both fighters get a spare axe for breaking shields.
    const axe = breakerAxe(this.config.weapon);
    if (this.config.shield && axe !== this.config.weapon) player.runCommand(`give @s minecraft:${axe}`);
    if (this.config.weapon === "bow" || this.config.weapon === "crossbow") player.runCommand("give @s minecraft:arrow 64");
    player.runCommand("give @s minecraft:cooked_beef 16");
    if (this.config.armor === "none") return;
    player.runCommand(`replaceitem entity @s slot.armor.head 0 minecraft:${this.config.armor}_helmet`);
    player.runCommand(`replaceitem entity @s slot.armor.chest 0 minecraft:${this.config.armor}_chestplate`);
    player.runCommand(`replaceitem entity @s slot.armor.legs 0 minecraft:${this.config.armor}_leggings`);
    player.runCommand(`replaceitem entity @s slot.armor.feet 0 minecraft:${this.config.armor}_boots`);
  }

  private tickMatch(match: ActiveMatch): void {
    if (this.match !== match || match.phase !== "playing" || !match.center || !match.dimension) return;
    match.elapsedTicks += 10;

    if (match.elapsedTicks % 20 === 0) {
      for (let i = 0; i < 32; i++) {
        const angle = (Math.PI * 2 * i) / 32;
        try {
          match.dimension.spawnParticle("minecraft:basic_smoke_particle", {
            x: match.center.x + Math.cos(angle) * ARENA_RADIUS,
            y: match.center.y + 0.2,
            z: match.center.z + Math.sin(angle) * ARENA_RADIUS
          });
        } catch { /* Particle visuals are optional on older runtimes. */ }
      }
    }

    for (const player of match.players) {
      if (!this.isOnline(player)) continue;
      const dx = player.location.x - match.center.x;
      const dz = player.location.z - match.center.z;
      const outside = dx * dx + dz * dz > ARENA_RADIUS * ARENA_RADIUS;
      if (!outside) {
        match.outsideTicks.delete(player.id);
        continue;
      }
      const ticks = (match.outsideTicks.get(player.id) ?? 0) + 10;
      match.outsideTicks.set(player.id, ticks);
      if (ticks === 10) player.sendMessage("§c[Duel] §fReturn inside the arena within 5 seconds!");
      if (ticks >= OUT_OF_BOUNDS_GRACE_TICKS) {
        const winner = match.players.find((p) => p.id !== player.id);
        this.finishMatch(match, winner, "left the arena");
        return;
      }
    }

    if (match.elapsedTicks >= this.config.timeLimitMinutes * 60 * 20) {
      this.finishMatch(match, undefined, "time limit");
    }
  }

  private finishMatch(match: ActiveMatch, winner: Player | undefined, reason: string): void {
    if (this.match !== match || match.phase === "result") return;
    match.phase = "result";
    if (match.tickId !== undefined) system.clearRun(match.tickId);
    match.brain?.stop();
    if (match.bot?.isValid) match.bot.remove();
    for (const player of match.players) {
      const originalMode = this.originalGameModes.get(player.id);
      if (originalMode !== undefined && this.isOnline(player)) player.setGameMode(originalMode);
      this.originalGameModes.delete(player.id);
    }
    if (match.players[0]) this.bots.delete(match.players[0].id);
    if (winner && this.isOnline(winner)) winner.sendMessage(`§a[Duel] §fYou win! (${reason})`);
    const loser = winner ? match.players.find((p) => p.id !== winner.id) : undefined;
    if (loser && this.isOnline(loser)) loser.sendMessage(`§e[Duel] §fYou lost. (${reason})`);
    if (!winner) this.announceToMatch(match, `§eMatch ended: ${reason}.`);
    system.runTimeout(() => { if (this.match === match) { this.match = undefined; this.announceQueue(); this.tryStartCountdown(); } }, 100);
  }

  private handlePlayerLeave(playerId: string): void {
    for (let i = this.queue.length - 1; i >= 0; i--) if (this.queue[i]?.id === playerId) this.queue.splice(i, 1);
    const match = this.match;
    if (!match || !match.players.some((p) => p.id === playerId)) return;
    if (match.practice) {
      this.finishMatch(match, undefined, "player disconnected");
      return;
    }
    const opponent = match.players.find((p) => p.id !== playerId);
    if (opponent && this.isOnline(opponent)) this.finishMatch(match, opponent, "opponent disconnected");
    else this.match = undefined;
  }

  private announceQueue(): void { world.sendMessage(`§e[Duel] §fPlayers waiting: ${this.queue.length}`); }
  private announceToMatch(match: ActiveMatch, message: string): void {
    for (const player of match.players) if (this.isOnline(player)) player.sendMessage(`§6[Duel] §f${message}`);
  }
  private isOnline(player: Player): boolean { return world.getPlayers().some((p) => p.id === player.id); }
}
