import { system, world, type Player } from "@minecraft/server";

type MatchPhase = "countdown" | "playing" | "result";

interface ActiveMatch {
  players: [Player, Player];
  phase: MatchPhase;
  countdown: number;
}

export class MatchManager {
  private readonly queue: Player[] = [];
  private match: ActiveMatch | undefined;

  initialize(): void {
    world.afterEvents.playerLeave.subscribe(({ playerId }) => {
      this.handlePlayerLeave(playerId);
    });
  }

  join(player: Player): void {
    if (!this.isOnline(player)) return;

    if (this.match?.players.some((participant) => participant.id === player.id)) {
      player.sendMessage("§e[Duel] §fYou are already in a match.");
      return;
    }

    if (this.queue.some((queued) => queued.id === player.id)) {
      player.sendMessage("§e[Duel] §fYou are already in the queue.");
      return;
    }

    this.queue.push(player);
    player.sendMessage(`§a[Duel] §fJoined the queue. Position: ${this.queue.length}`);
    this.announceQueue();
    this.tryStartCountdown();
  }

  leave(player: Player): void {
    const queueIndex = this.queue.findIndex((queued) => queued.id === player.id);

    if (queueIndex !== -1) {
      this.queue.splice(queueIndex, 1);
      player.sendMessage("§e[Duel] §fYou left the queue.");
      this.announceQueue();
      return;
    }

    const match = this.match;
    if (!match || !match.players.some((participant) => participant.id === player.id)) {
      player.sendMessage("§e[Duel] §fYou are not queued or in a match.");
      return;
    }

    const opponent = match.players.find((participant) => participant.id !== player.id);
    if (match.phase === "countdown" && opponent && this.isOnline(opponent)) {
      this.match = undefined;
      this.queue.unshift(opponent);
      opponent.sendMessage("§e[Duel] §fThe countdown was cancelled. You have been returned to the queue.");
      player.sendMessage("§e[Duel] §fYou left the match.");
      this.tryStartCountdown();
      return;
    }

    if (match.phase === "playing" && opponent) {
      player.sendMessage("§e[Duel] §fYou left the match.");
      this.finishMatch(match, opponent);
    }
  }

  getStatus(): string {
    const match = this.match;
    if (match?.phase === "countdown") {
      return `Match starting: ${match.players.map((player) => player.name).join(" vs ")}`;
    }
    if (match?.phase === "playing") {
      return `Match in progress: ${match.players.map((player) => player.name).join(" vs ")}`;
    }
    if (match?.phase === "result") {
      return "A match result is being displayed.";
    }
    return `Waiting for players. Queue: ${this.queue.length}`;
  }

  /**
   * Called by the configured non-combat objective (for example, reaching
   * the finish area). Only a participant in the active match can complete it.
   */
  completeObjective(player: Player): void {
    const match = this.match;
    if (!match || match.phase !== "playing") return;
    if (!match.players.some((participant) => participant.id === player.id)) return;

    this.finishMatch(match, player);
  }

  private tryStartCountdown(): void {
    if (this.match) return;

    while (this.queue.length > 0 && !this.isOnline(this.queue[0])) {
      this.queue.shift();
    }

    if (this.queue.length < 2) return;

    const first = this.queue.shift();
    const second = this.queue.shift();
    if (!first || !second) return;

    const match: ActiveMatch = {
      players: [first, second],
      phase: "countdown",
      countdown: 5
    };

    this.match = match;
    this.countdownStep(match);
  }

  private countdownStep(match: ActiveMatch): void {
    if (this.match !== match || match.phase !== "countdown") return;

    const onlinePlayers = match.players.filter((player) => this.isOnline(player));
    if (onlinePlayers.length !== 2) {
      this.match = undefined;
      for (const player of onlinePlayers) {
        this.queue.unshift(player);
        player.sendMessage("§e[Duel] §fThe countdown was cancelled. You have been returned to the queue.");
      }
      this.tryStartCountdown();
      return;
    }

    if (match.countdown === 0) {
      match.phase = "playing";
      this.announceToMatch(match, "§aGo! Reach the arena's finish objective to win.");
      return;
    }

    this.announceToMatch(match, `§eStarting in §f${match.countdown}§e...`);
    match.countdown -= 1;
    system.runTimeout(() => this.countdownStep(match), 20);
  }

  private finishMatch(match: ActiveMatch, winner: Player): void {
    if (this.match !== match || match.phase !== "playing") return;

    match.phase = "result";
    const loser = match.players.find((player) => player.id !== winner.id);

    if (this.isOnline(winner)) {
      winner.sendMessage("§a[Duel] §fYou completed the objective. You win!");
    }
    if (loser && this.isOnline(loser)) {
      loser.sendMessage(`§e[Duel] §f${winner.name} completed the objective.`);
    }

    system.runTimeout(() => {
      if (this.match !== match) return;
      this.match = undefined;
      this.announceQueue();
      this.tryStartCountdown();
    }, 100);
  }

  private handlePlayerLeave(playerId: string): void {
    for (let index = this.queue.length - 1; index >= 0; index -= 1) {
      if (this.queue[index]?.id === playerId) this.queue.splice(index, 1);
    }

    const match = this.match;
    if (!match || !match.players.some((player) => player.id === playerId)) return;

    const opponent = match.players.find((player) => player.id !== playerId);
    if (!opponent || !this.isOnline(opponent)) {
      this.match = undefined;
      this.tryStartCountdown();
      return;
    }

    if (match.phase === "countdown") {
      this.match = undefined;
      this.queue.unshift(opponent);
      opponent.sendMessage("§e[Duel] §fThe other player disconnected. You are back in the queue.");
      this.tryStartCountdown();
      return;
    }

    if (match.phase === "playing") this.finishMatch(match, opponent);
  }

  private announceQueue(): void {
    world.sendMessage(`§e[Duel] §fPlayers waiting: ${this.queue.length}`);
  }

  private announceToMatch(match: ActiveMatch, message: string): void {
    for (const player of match.players) {
      if (this.isOnline(player)) player.sendMessage(`§6[Duel] §f${message}`);
    }
  }

  private isOnline(player: Player): boolean {
    return world.getPlayers().some((onlinePlayer) => onlinePlayer.id === player.id);
  }
}
