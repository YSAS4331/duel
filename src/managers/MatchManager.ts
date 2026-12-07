import { system, world, type Entity, type Player } from "@minecraft/server";
import { DEFAULT_DUEL_CONFIG, type DuelConfig } from "../config/DuelConfig.js";

type MatchPhase = "countdown" | "playing" | "result";
interface ActiveMatch { players: [Player, Player]; phase: MatchPhase; countdown: number; }

export class MatchManager {
  private readonly queue: Player[] = [];
  private readonly bots = new Map<string, Entity>();
  private match: ActiveMatch | undefined;
  private config: DuelConfig = { ...DEFAULT_DUEL_CONFIG };

  initialize(): void {
    world.afterEvents.playerLeave.subscribe(({ playerId }) => this.handlePlayerLeave(playerId));
    world.afterEvents.entityDie.subscribe(({ deadEntity }) => {
      if (deadEntity.typeId !== "minecraft:player") return;
      const loser = deadEntity as Player;
      const match = this.match;
      if (!match || match.phase !== "playing" || !match.players.some((p) => p.id === loser.id)) return;
      const winner = match.players.find((p) => p.id !== loser.id);
      if (winner) this.finishMatch(match, winner, "opponent defeated");
    });
  }

  spawnBot(player: Player): void {
    const current = this.bots.get(player.id);
    if (current?.isValid) {
      player.sendMessage("§e[Duel] §fYour sparring bot already exists. Use /duel:botremove first.");
      return;
    }
    const location = player.location;
    const bot = player.dimension.spawnEntity("minecraft:husk", {
      x: location.x + 3,
      y: location.y,
      z: location.z
    });
    bot.nameTag = "§cDuel Bot";
    bot.addTag("duel_sparring_bot");
    this.bots.set(player.id, bot);
    player.sendMessage("§a[Duel] §fSparring bot spawned. It will automatically target nearby players.");
  }

  removeBots(player: Player): void {
    const bot = this.bots.get(player.id);
    if (bot?.isValid) bot.remove();
    this.bots.delete(player.id);
    player.sendMessage("§e[Duel] §fYour sparring bot was removed.");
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
    const opponent = match.players.find((p) => p.id !== player.id);
    if (opponent) this.finishMatch(match, opponent, "opponent left");
  }

  getStatus(): string {
    if (this.match?.phase === "countdown") return `Starting: ${this.match.players.map((p) => p.name).join(" vs ")}`;
    if (this.match?.phase === "playing") return `Playing: ${this.match.players.map((p) => p.name).join(" vs ")}`;
    return `Waiting for players. Queue: ${this.queue.length}`;
  }

  private tryStartCountdown(): void {
    if (this.match) return;
    while (this.queue.length && !this.isOnline(this.queue[0]!)) this.queue.shift();
    if (this.queue.length < 2) return;
    const first = this.queue.shift()!;
    const second = this.queue.shift()!;
    const match: ActiveMatch = { players: [first, second], phase: "countdown", countdown: 5 };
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
    const [a, b] = match.players;
    const origin = a.location;
    const dimension = a.dimension;
    a.teleport({ x: origin.x - 3, y: origin.y, z: origin.z }, { dimension });
    b.teleport({ x: origin.x + 3, y: origin.y, z: origin.z }, { dimension });
    this.preparePlayer(a);
    this.preparePlayer(b);
    match.phase = "playing";
    this.announceToMatch(match, "§aFight!");
    system.runTimeout(() => {
      if (this.match === match && match.phase === "playing") this.finishMatch(match, undefined, "time limit");
    }, this.config.timeLimitMinutes * 60 * 20);
  }

  private preparePlayer(player: Player): void {
    player.runCommand("clear @s");
    player.runCommand(`give @s minecraft:${this.config.weapon}`);
    if (this.config.weapon === "bow" || this.config.weapon === "crossbow") player.runCommand("give @s minecraft:arrow 64");
    player.runCommand("give @s minecraft:cooked_beef 16");
    if (this.config.armor === "none") return;
    player.runCommand(`replaceitem entity @s slot.armor.head 0 minecraft:${this.config.armor}_helmet`);
    player.runCommand(`replaceitem entity @s slot.armor.chest 0 minecraft:${this.config.armor}_chestplate`);
    player.runCommand(`replaceitem entity @s slot.armor.legs 0 minecraft:${this.config.armor}_leggings`);
    player.runCommand(`replaceitem entity @s slot.armor.feet 0 minecraft:${this.config.armor}_boots`);
  }

  private finishMatch(match: ActiveMatch, winner: Player | undefined, reason: string): void {
    if (this.match !== match || match.phase === "result") return;
    match.phase = "result";
    if (winner && this.isOnline(winner)) winner.sendMessage(`§a[Duel] §fYou win! (${reason})`);
    const loser = winner ? match.players.find((p) => p.id !== winner.id) : undefined;
    if (loser && this.isOnline(loser)) loser.sendMessage(`§e[Duel] §fYou lost. (${reason})`);
    if (!winner) this.announceToMatch(match, "§eTime limit reached. Draw!");
    system.runTimeout(() => { if (this.match === match) { this.match = undefined; this.announceQueue(); this.tryStartCountdown(); } }, 100);
  }

  private handlePlayerLeave(playerId: string): void {
    for (let i = this.queue.length - 1; i >= 0; i--) if (this.queue[i]?.id === playerId) this.queue.splice(i, 1);
    const match = this.match;
    if (!match || !match.players.some((p) => p.id === playerId)) return;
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
