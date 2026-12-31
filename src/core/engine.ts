import { stateHash } from "./hash.ts";
import { rngVersion, seedStreams, type Streams } from "./rng.ts";
import { handRefreshLimit } from "./types.ts";
import { resolve } from "./combat.ts";
import type { Battle, BattleState, Command, Effect, Pattern, Row, Start } from "./types.ts";
export type { Battle, BattleState, Command } from "./types.ts";

export const engineVersion = "m0-2b-v4";
export const validId = (id: string) => typeof id === "string" && id.trim().length > 0;
const validIds = (ids: string[]) => Array.isArray(ids) && Array.from(ids).every(validId)
  && new Set(ids).size === ids.length;
const natural = (n: number) => Number.isSafeInteger(n) && n >= 0;
const positive = (n: number) => natural(n) && n > 0;

export function validateBattle(b: Battle) {
  function effects(list: Effect[], owner: "card" | "enemy" | "relic", chosen = false) {
    return list.length && list.every(e => {
      if (e.kind === "cleanse") return owner === "card" && e.target === "self" && !("amount" in e);
      if (!natural(e.amount)) return false;
      if (e.kind === "heal") return owner === "card" && e.target === "self";
      if (e.kind === "draw") return owner !== "enemy";
      if (!["self", "player", "chosen", "all"].includes(e.target)
        || (e.target === "chosen" && !chosen) || (owner === "enemy" && e.target === "all")) return false;
      if (e.kind !== "status") return e.kind === "attack" || e.kind === "barrier";
      if (e.status === "overheat") return e.target === "player" || (owner !== "enemy" && e.target === "self");
      return ["leak", "power", "weak", "vulnerable"].includes(e.status);
    });
  }
  function pattern(p: Pattern) {
    return ["cycle", "weighted", "shuffle"].includes(p.mode) && p.actions.length
      && (p.mode !== "shuffle" || p.actions.every(a => a.weight === undefined))
      && validIds(p.actions.map(a => a.id))
      && p.actions.every(a => positive(a.weight ?? 1) && effects(a.effects, "enemy"))
      && positive(p.actions.reduce((n, a) => n + (a.weight ?? 1), 0));
  }
  const { placement, rules, cards, enemies, relics } = b;
  if (!validId(b.contentVersion) || !positive(b.playerHp) || !positive(b.maxHp) || b.playerHp > b.maxHp
    || !natural(rules.energy)
    || !natural(rules.draw) || !positive(rules.threshold) || !positive(rules.cap)
    || !placement.length || placement.length > 3 || !validIds(placement.map(p => p.id))
    || !placement.every(p => !["player", "self", "all"].includes(p.id) && enemies.some(e => e.id === p.enemy))
    || !validIds(cards.map(c => c.id)) || !validIds(enemies.map(e => e.id)) || !validIds(relics.map(r => r.id))
    || !cards.every(c => natural(c.cost) && ["self", "chosen", "all"].includes(c.target)
      && effects(c.effects, "card", c.target === "chosen") && effects(c.upgraded, "card", c.target === "chosen"))
    || !enemies.every(e => positive(e.hp) && pattern(e.pattern) && (!e.death || e.death === "leak_burst")
      && (!e.second || (positive(e.second.percent) && e.second.percent <= 100 && pattern(e.second.pattern))))
    || !relics.every(r => r.triggers.every(t => ["death", "player_turn_end"].includes(t.on)
      && effects(t.effects, "relic")))) throw new RangeError("Invalid battle parameters");
}

export function initial(start: Start, battle: Battle, streams: Streams = seedStreams(start.seed)): BattleState {
  return {
    turn: 1, phase: "combat_start", result: "continue", hp: battle.playerHp, energy: 0,
    handRefreshRemaining: handRefreshLimit, barrier: 0, statuses: {}, deck: start.deck, relics: start.relics,
    enemies: battle.placement.map(p => {
      const def = battle.enemies.find(e => e.id === p.enemy)!;
      return { id: p.id, enemy: p.enemy, hp: def.hp, barrier: 0, statuses: {},
        intent: def.pattern.actions[0]!, cursor: 0, intentBag: [], second: false };
    }),
    zones: { draw: start.deck.map(c => c.id), hand: [], discard: [], exhaust: [], resolving: [] },
    streams,
  };
}

export function validate(input: Command, battle: Battle, state?: BattleState): Command | undefined {
  const { type, id } = input;
  if (!validId(id)) return;
  if (type === "run_start") {
    const { seed, deck, relics } = input;
    if (state || seed !== (seed >>> 0) || !Array.isArray(deck) || !Array.isArray(relics)) return;
    const instances = Array.from(deck, c => ({ id: c?.id, card: c?.card, upgraded: c?.upgraded }));
    const owned = [...relics];
    if (!validIds(instances.map(c => c.id)) || !instances.every(c => typeof c.upgraded === "boolean"
      && battle.cards.some(d => d.id === c.card)) || !validIds(owned)
      || !owned.every(r => battle.relics.some(d => d.id === r))) return;
    return { type, id, seed, deck: instances, relics: owned };
  }
  if (state?.phase !== "player_action") return;
  if (type === "hand_refresh" && state.handRefreshRemaining > 0) return { type, id };
  if (type === "end_turn") return { type, id };
  if (type === "play_card") {
    const { card, target } = input;
    const instance = state.deck.find(c => c.id === card);
    const def = battle.cards.find(c => c.id === instance?.card);
    if (def && state.energy >= def.cost && state.zones.hand.includes(card)
      && (def.target === "chosen" ? state.enemies.some(e => e.id === target && e.hp > 0)
        : target === def.target)) return { type, id, card, target };
  }
  return;
}

export function createEngine(config: Battle) {
  const battle = structuredClone(config);
  validateBattle(battle);
  const commands: Command[] = [];
  const trace: Row[] = [];
  const turns: { turn: number; hash: string }[] = [];
  let current: BattleState | undefined;
  let busy = false;

  function dispatch(input: Command): boolean {
    if (busy || !input) return false;
    busy = true;
    try {
      const command = validate(input, battle, current);
      if (!command || commands.some(c => c.id === command.id)) return false;
      const state = command.type === "run_start" ? initial(command, battle) : structuredClone(current!);
      const rows: Row[] = [];
      const completed = resolve(state, battle, command, rows);
      current = state;
      commands.push(command);
      for (const row of rows) trace.push(row);
      if (completed) turns.push(completed);
      return true;
    } finally {
      busy = false;
    }
  }

  function record() {
    if (!current) throw new Error("Run has not started");
    const finalHash = stateHash(current);
    const checkpoints = current.result === "continue"
      ? [...turns, { turn: current.turn, hash: finalHash }] : turns;
    return structuredClone({
      engineVersion, rngVersion, contentVersion: battle.contentVersion, commands,
      streams: current.streams, trace, turns: checkpoints, finalHash,
    });
  }

  return { dispatch, record, snapshot: () => structuredClone(current) };
}
