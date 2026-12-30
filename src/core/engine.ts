import { EffectQueue } from "./effect-queue.ts";
import { stateHash } from "./hash.ts";
import { next, rngVersion, seedStreams, shuffle, type Streams } from "./rng.ts";

// Single attack definition and one enemy type for the harness.
export type Battle = {
  contentVersion: string;
  card: { id: string; cost: number; damage: number };
  playerHp: number;
  enemy: { hp: number; attacks: number[] };
  placement: string[];
};

type Start = { type: "run_start"; id: string; seed: number; deck: string[]; cardId: string };
export type Command = Start | { type: "end_turn"; id: string }
  | { type: "play_card"; id: string; card: string; target: string };

type Phase = "combat_start" | "player_turn_start" | "player_action" | "player_turn_end"
  | "enemy_turn_start" | "enemy_action" | "enemy_turn_end" | "combat_end";
type Zone = "draw" | "hand" | "discard" | "resolving" | "exhaust";
type Enemy = { id: string; hp: number; intent: number };
export type BattleState = {
  turn: number;
  phase: Phase;
  result: "continue" | "victory" | "defeat";
  hp: number;
  energy: number;
  enemies: Enemy[];
  cardId: string;
  zones: Record<Zone, string[]>;
  streams: Streams;
};

type Row = { turn: number; event: string; [field: string]: string | number };
const validId = (id: string) => typeof id === "string" && id.trim().length > 0;
const validIds = (ids: string[]) => Array.isArray(ids) && Array.from(ids).every(validId)
  && new Set(ids).size === ids.length;

function initial(start: Start, battle: Battle): BattleState {
  return {
    turn: 1, phase: "combat_start", result: "continue", hp: battle.playerHp, energy: 0,
    enemies: battle.placement.map(id => ({ id, hp: battle.enemy.hp, intent: 0 })),
    cardId: start.cardId,
    zones: { draw: [...start.deck], hand: [], discard: [], exhaust: [], resolving: [] },
    streams: seedStreams(start.seed),
  };
}

function validate(input: Command, battle: Battle, state?: BattleState): Command | undefined {
  const { type, id } = input;
  if (!validId(id)) return;
  if (type === "run_start") {
    const { seed, deck, cardId } = input;
    if (state || !Number.isInteger(seed) || seed !== (seed >>> 0)
      || cardId !== battle.card.id || !Array.isArray(deck)) return;
    const instances = [...deck];
    if (!validIds(instances)) return;
    return { type, id, seed, deck: instances, cardId };
  }
  if (state?.phase !== "player_action") return;
  if (type === "end_turn") return { type, id };
  if (type === "play_card") {
    const { card, target } = input;
    if (state.energy >= battle.card.cost && state.zones.hand.includes(card)
      && state.enemies.some(e => e.id === target && e.hp > 0)) return { type, id, card, target };
  }
  return;
}

export function createEngine(config: Battle) {
  const battle = structuredClone(config);
  const { card, enemy, placement, playerHp, contentVersion } = battle;
  if (!validId(contentVersion) || !validId(card.id) || !validIds(placement)
    || !placement.length || placement.includes("player") || !enemy.attacks.length
    || ![card.cost, card.damage, ...enemy.attacks].every(n => Number.isSafeInteger(n) && n >= 0)
    || ![playerHp, enemy.hp].every(n => Number.isSafeInteger(n) && n > 0)) {
    throw new RangeError("Invalid battle parameters");
  }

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
      // Commit state, trace and input together only after all effects complete.
      const state = command.type === "run_start" ? initial(command, battle) : structuredClone(current!);
      const rows: Row[] = [];
      const completed = resolve(state, battle, command, rows);
      current = state;
      commands.push(command);
      trace.push(...rows);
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
      engineVersion: "m0-2a-v1", rngVersion, contentVersion, commands,
      streams: current.streams, trace, turns: checkpoints, finalHash,
    });
  }

  return { dispatch, record, snapshot: () => structuredClone(current) };
}

function resolve(s: BattleState, battle: Battle, cmd: Command, rows: Row[]) {
  const queue = new EffectQueue();
  const { zones, streams } = s;
  function log(event: string, fields: Record<string, string | number> = {}) {
    rows.push({ turn: s.turn, event, ...fields });
  }
  function enter(phase: Phase) {
    s.phase = phase;
    log("phase:enter", { phase });
  }
  function exit() {
    log("phase:exit", { phase: s.phase });
  }
  function move(card: string, from: Zone, to: Zone) {
    const index = zones[from].indexOf(card);
    if (index < 0) throw new Error("Missing card: " + card);
    zones[from].splice(index, 1);
    zones[to].push(card);
    log("zone:move", { card, from, to });
  }
  function mix(from: "deck" | "discard") {
    if (from === "discard") {
      zones.draw = zones.discard;
      zones.discard = [];
    }
    shuffle(zones.draw, streams);
    log("zone:shuffle", { from, count: zones.draw.length, rng: "shuffle", draws: streams.shuffle.draws });
  }
  function startTurn() {
    enter("player_turn_start");
    s.energy = 3;
    log("energy:reset", { energy: s.energy });
    // No discard producers during this draw. A refill empties discard.
    for (let i = 0; i < 5; i++) {
      if (!zones.draw.length && zones.discard.length) mix("discard");
      if (!zones.draw.length) break;
      move(zones.draw[0]!, "draw", "hand");
    }
    exit();
    enter("player_action");
  }
  function chooseIntents() {
    const { attacks } = battle.enemy;
    for (const e of s.enemies) {
      if (!e.hp) continue;
      const index = Math.floor(next(streams.combat) * attacks.length);
      e.intent = attacks[index]!;
      log("intent:set", { actor: e.id, damage: e.intent, draws: streams.combat.draws });
    }
  }
  function attack(source: string, target: Enemy | BattleState, damage: number) {
    queue.enqueue(() => {
      const id = "id" in target ? target.id : "player";
      const before = target.hp;
      target.hp = Math.max(0, before - damage);
      log("damage:dealt", { source, target: id, damage, before, after: target.hp });
      if (!target.hp) {
        log("death:confirmed", { actor: id });
        if (target === s) {
          log("queue:discarded", { pending: queue.pending });
          queue.discard();
        }
      }
    });
    queue.drain();
    if (s.hp) log("queue:drained", { pending: queue.pending });
  }
  function checkEnd() {
    const alive = s.enemies.filter(e => e.hp > 0).length;
    if (!s.hp) s.result = "defeat";
    else if (!alive) s.result = "victory";
    if (s.hp) log("combat:check_end", { alive, result: s.result });
    if (s.result === "continue") return false;
    if (s.hp) exit();
    s.phase = "combat_end";
    log("combat:end", { result: s.result });
    return true;
  }
  const checkpoint = () => ({ turn: s.turn, hash: stateHash(s) });

  log("command:accepted", { type: cmd.type, id: cmd.id });
  if (cmd.type === "run_start") {
    enter("combat_start");
    mix("deck");
    chooseIntents();
    exit();
    startTurn();
    return;
  }
  if (cmd.type === "play_card") {
    s.energy -= battle.card.cost;
    log("energy:pay", { cost: battle.card.cost, energy: s.energy });
    move(cmd.card, "hand", "resolving");
    attack(cmd.card, s.enemies.find(e => e.id === cmd.target)!, battle.card.damage);
    move(cmd.card, "resolving", "discard");
    return checkEnd() ? checkpoint() : undefined;
  }

  exit();
  enter("player_turn_end");
  for (const card of [...zones.hand]) move(card, "hand", "discard");
  if (checkEnd()) return checkpoint();
  exit();
  enter("enemy_turn_start");
  exit();
  enter("enemy_action");
  for (const e of s.enemies) {
    if (!e.hp) continue;
    attack(e.id, s, e.intent);
    if (checkEnd()) return checkpoint();
  }
  exit();
  enter("enemy_turn_end");
  chooseIntents();
  if (checkEnd()) return checkpoint();
  exit();
  const completed = checkpoint();
  s.turn++;
  startTurn();
  return completed;
}
