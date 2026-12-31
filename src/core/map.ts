import { engineVersion, initial, validId, validate, validateBattle } from "./engine.ts";
import { canonical, fingerprint, stateHash } from "./hash.ts";
import { resolve } from "./combat.ts";
import { next, rngVersion, seedStreams, type Streams } from "./rng.ts";
import type { Action, BattleState, Catalog, Encounter, Instance, ReadonlyView, Row, Start } from "./types.ts";

type Fight<N extends string> = { node: N; placement: Encounter };
type Fork<N extends string> = { node: N; choices: ["reward", "rest"] | ["rest", "reward"] };
export type Campaign = Catalog & {
  maxHp: number; startingDeck: string[]; startingRelic: string; relicPool: [string, string];
  rewardPool: string[]; rewardCount: number; healPercent: number;
  map: [Fight<"N1">, Fight<"N2">, Fork<"N3">, Fight<"N4">, Fork<"N5">, Fight<"N6">];
};
export type RunCommand = Action | Start | ({ id: string } & (
  | { type: "map_select"; node: string; choice?: "reward" | "rest" }
  | { type: "reward_reroll" }
  | { type: "reward_pick"; card: string } | { type: "reward_skip" }
  | { type: "relic_pick"; relic: string } | { type: "relic_skip" }
  | { type: "rest_choose"; action: "upgrade"; card: string }
  | { type: "rest_choose"; action: "heal" }
));
type Run = {
  screen: "map" | "battle" | "reward" | "relic" | "rest" | "victory" | "defeat";
  index: number; hp: number; deck: Instance[]; relics: string[]; streams: Streams;
  rewardRerollUsed: boolean; options: string[]; battle: BattleState | null;
};
export type Snapshot = ReadonlyView<Run>;

export function startCommand(c: Campaign, seed: number, id: string): Start {
  return { type: "run_start", id, seed, relics: [c.startingRelic],
    deck: c.startingDeck.map((card, i) => instance(card, i)) };
}
function instance(card: string, i: number): Instance {
  return { id: "c" + String(i + 1).padStart(2, "0"), card, upgraded: false };
}
function runHash(s: Run) {
  return fingerprint(canonical({ ...s, battle: s.battle && stateHash(s.battle) }));
}
function validateCampaign(c: Campaign) {
  if (c.map.length !== 6 || !c.map.every((n, i) => n.node === "N" + (i + 1)
    && (i === 2 || i === 4 ? "choices" in n && n.choices.includes("reward") && n.choices.includes("rest")
      : "placement" in n))) throw new RangeError("Invalid map");
  const pool = [c.startingRelic, ...c.relicPool];
  if (new Set(pool).size !== 3 || !pool.every(id => c.relics.some(r => r.id === id))
    || new Set(c.rewardPool).size !== c.rewardPool.length || !Number.isInteger(c.rewardCount)
    || c.rewardCount < 1 || c.rewardCount > c.rewardPool.length
    || !Number.isInteger(c.healPercent) || c.healPercent < 0 || c.healPercent > 100
    || ![...c.startingDeck, ...c.rewardPool].every(id => c.cards.some(card => card.id === id))) {
    throw new RangeError("Invalid campaign");
  }
  for (const n of c.map) if ("placement" in n) validateBattle({ ...c, placement: n.placement, playerHp: c.maxHp });
}

export function createRun(input: Campaign) {
  const c = structuredClone(input);
  validateCampaign(c);
  let current: Run | undefined;
  let busy = false;
  const commands: RunCommand[] = [];
  const trace: Row[] = [];
  const turns: { turn: number; hash: string }[] = [];

  function advance(s: Run) {
    s.index++;
    s.options = [];
    s.screen = "map";
  }
  function afterCombat(s: Run) {
    const b = s.battle!;
    s.hp = b.hp;
    if (b.result === "continue") return;
    if (!b.hp || s.index === 5) {
      s.screen = b.hp ? "victory" : "defeat";
      return;
    }
    s.battle = null;
    s.screen = "reward";
    dealRewards(s, [...c.rewardPool]);
  }
  function dealRewards(s: Run, available: string[]) {
    s.options = [];
    for (let i = 0; i < c.rewardCount; i++) {
      const pick = Math.floor(next(s.streams.reward) * available.length);
      s.options.push(available.splice(pick, 1)[0]!);
    }
  }

  function apply(s: Run, raw: Exclude<RunCommand, Start>, rows: Row[],
    completed: typeof turns): RunCommand | undefined {
    const { type, id } = raw;
    const n = c.map[s.index]!;
    if (s.screen === "map" && type === "map_select" && raw.node === n.node) {
      const choice = raw.choice;
      if ("choices" in n) {
        if (choice !== "reward" && choice !== "rest") return;
        s.screen = choice === "reward" ? "relic" : "rest";
        if (s.screen === "relic") s.options = c.relicPool.filter(r => !s.relics.includes(r));
        return { type, id, node: n.node, choice };
      }
      if (choice !== undefined) return;
      const config = { ...c, placement: n.placement, playerHp: s.hp };
      const auto: Start = { id, type: "run_start", deck: s.deck, relics: s.relics, seed: 0 };
      s.battle = initial(auto, config, s.streams);
      s.screen = "battle";
      resolve(s.battle, config, auto, rows);
      rows.shift(); // combat initialization is automatic
      return { type, id, node: n.node };
    }
    if (s.screen === "battle" && s.battle && "placement" in n &&
      (type === "play_card" || type === "end_turn" || type === "hand_refresh")) {
      const config = { ...c, placement: n.placement, playerHp: s.hp };
      const command = validate(raw, config, s.battle);
      if (!command || command.type === "run_start") return;
      const end = resolve(s.battle, config, command, rows);
      if (end) completed.push(end);
      afterCombat(s);
      return command;
    }
    if (s.screen === "reward") {
      if (type === "reward_reroll" && !s.rewardRerollUsed) {
        const available = c.rewardPool.filter(card => !s.options.includes(card));
        if (available.length < c.rewardCount) return;
        dealRewards(s, available);
        s.rewardRerollUsed = true;
        rows.push({ turn: 0, event: "reward:reroll", options: JSON.stringify(s.options), draws: s.streams.reward.draws });
        return { type, id };
      }
      if (type === "reward_pick") {
        const card = raw.card;
        if (!s.options.includes(card)) return;
        s.deck.push(instance(card, s.deck.length));
        advance(s);
        return { type, id, card };
      }
      if (type === "reward_skip") {
        advance(s);
        return { type, id };
      }
    }
    if (s.screen === "relic") {
      if (type === "relic_pick") {
        const relic = raw.relic;
        if (!s.options.includes(relic)) return;
        s.relics.push(relic);
        advance(s);
        return { type, id, relic };
      }
      if (type === "relic_skip") {
        advance(s);
        return { type, id };
      }
    }
    if (s.screen === "rest" && type === "rest_choose") {
      const action = raw.action;
      if (action === "heal") {
        s.hp = Math.min(c.maxHp, s.hp + Math.ceil(c.maxHp * c.healPercent / 100));
        advance(s);
        return { type, id, action };
      }
      if (action === "upgrade") {
        const card = raw.card;
        const item = s.deck.find(x => x.id === card);
        if (!item || item.upgraded) return;
        item.upgraded = true;
        advance(s);
        return { type, id, action, card };
      }
    }
    return;
  }

  function dispatch(raw: RunCommand): boolean {
    if (busy || !raw) return false;
    busy = true;
    try {
      const { id, type } = raw;
      if (!validId(id) || commands.some(x => x.id === id)) return false;
      if (type === "run_start") {
        if (current) return false;
        const command = validate(raw, { ...c, playerHp: c.maxHp, placement: c.map[0].placement });
        if (!command || command.type !== type || canonical(command) !== canonical(startCommand(c, command.seed, id))) return false;
        current = { screen: "map", index: 0, hp: c.maxHp, deck: structuredClone(command.deck),
          relics: [...command.relics], streams: seedStreams(command.seed), battle: null, options: [], rewardRerollUsed: false };
        trace.push({ turn: 0, event: "command:accepted", type, id });
        commands.push(command);
        return true;
      }
      if (!current) return false;
      const state = structuredClone(current);
      const rows: Row[] = [];
      const completed: typeof turns = [];
      const command = apply(state, raw, rows, completed);
      if (!command || command.type !== type || command.id !== id) return false;
      if (current.screen !== "battle") rows.unshift({ turn: 0, event: "command:accepted", type, id });
      if (current.screen !== state.screen) rows.push({ turn: state.battle?.turn ?? 0, event: "screen",
        screen: state.screen, index: state.index, options: JSON.stringify(state.options) });
      for (const row of rows) trace.push(row);
      turns.push(...completed);
      current = state;
      commands.push(command);
      return true;
    } finally {
      busy = false;
    }
  }
  function record() {
    if (!current) throw new Error("Run has not started");
    return structuredClone({ engineVersion, rngVersion, contentVersion: c.contentVersion, commands,
      streams: current.streams, turns: current.screen === "battle" && current.battle
        ? [...turns, { turn: current.battle.turn, hash: stateHash(current.battle) }] : turns,
      trace, finalHash: runHash(current) });
  }
  return { dispatch, record, snapshot: (): Snapshot | undefined => structuredClone(current) };
}
