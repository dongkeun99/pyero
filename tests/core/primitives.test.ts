import assert from "node:assert/strict";
import { test } from "node:test";
import { createEngine } from "../../src/core/engine.ts";
import { stateHash } from "../../src/core/hash.ts";
import { createRun, startCommand, type RunCommand } from "../../src/core/map.ts";
import { next, shuffle } from "../../src/core/rng.ts";
import { load, save, saveKey } from "../../src/core/save.ts";
import type { Effect, Status } from "../../src/core/types.ts";
import { attack, battle, start } from "../_fixtures/battle.ts";
import { campaign } from "../_fixtures/campaign.ts";

const heal = (amount: number): Effect => ({ kind: "heal", target: "self", amount });
const cleanse = { kind: "cleanse", target: "self" } as const;
const status = (status: Status, amount: number): Effect => ({ kind: "status", target: "self", status, amount });

function play(hp: number, ...effects: Effect[]) {
  const config = structuredClone(battle);
  config.playerHp = hp;
  config.maxHp = 40;
  config.cards[0]!.effects = effects;
  const engine = createEngine(config);
  assert.ok(engine.dispatch(start));
  assert.ok(engine.dispatch({ type: "play_card", id: "p", card: "c07", target: "unitA" }));
  return engine;
}

test("single battle bounds and card-only self effects", () => {
  for (const playerHp of [0, -1, 1.5, 16]) assert.throws(() => createEngine({ ...battle, playerHp }), RangeError);
  for (const maxHp of [0, 15.5, Infinity]) assert.throws(() => createEngine({ ...battle, maxHp }), RangeError);
  for (const e of [heal(3), cleanse]) {
    const config = structuredClone(battle);
    config.enemies[0]!.pattern.actions[0]!.effects = [e];
    assert.throws(() => createEngine(config), RangeError);
    assert.throws(() => createEngine({ ...battle, relics: [{ id: "r", triggers: [{ on: "death", effects: [e] }] }] }), RangeError);
    assert.throws(() => play(20, { ...e, target: "player" } as Effect), RangeError);
  }
  for (const e of [heal(-1), heal(1.5), { ...cleanse, amount: 0 }]) assert.throws(() => play(20, e), RangeError);
});

test("heal resolves requested and effective HP separately", () => {
  for (const [before, amount, actual] of [[40, 3, 0], [20, 6, 6], [37, 6, 3], [39, Number.MAX_SAFE_INTEGER, 1]] as const) {
    const engine = play(before, heal(amount));
    assert.equal(engine.snapshot()?.hp, before + actual);
    assert.deepEqual(engine.record().trace.filter(r => r.event === "effect:resolve" || r.event === "heal"), [
      { turn: 1, event: "effect:resolve", effect: "heal", source: "c07", target: "player", amount },
      { turn: 1, event: "heal", before, actual, after: before + actual },
    ]);
  }
});

test("fatal damage discards pending heal and cleanse", () => {
  const engine = play(1, attack(1, "self"), heal(6), cleanse);
  assert.equal(engine.snapshot()?.hp, 0);
  assert.equal(engine.snapshot()?.result, "defeat");
  const { trace } = engine.record();
  assert.equal(trace.find(r => r.event === "queue:discarded")?.["effects"], '["c07:heal","c07:cleanse"]');
  assert.ok(!trace.some(r => ["effect:resolve", "heal", "status:remove"].includes(r.event)));
  assert.equal(engine.dispatch({ type: "hand_refresh", id: "late" }), false);
});

test("cleanse removes in contract order, preserves power and barrier and permits reapplication", () => {
  const engine = play(20, status("vulnerable", 4), status("weak", 3), status("power", 9),
    status("overheat", 200), status("leak", 1), { kind: "barrier", target: "self", amount: 7 },
    cleanse, status("weak", 2));
  assert.deepEqual(engine.snapshot()?.statuses, { power: 9, weak: 2 });
  assert.equal(engine.snapshot()?.barrier, 7);
  const { trace } = engine.record();
  const index = trace.findIndex(r => r["effect"] === "cleanse");
  assert.deepEqual(trace.slice(index, index + 5), [
    { turn: 1, event: "effect:resolve", source: "c07", target: "player", effect: "cleanse" },
    ...["leak", "overheat", "weak", "vulnerable"].map((status, i) => ({
      turn: 1, event: "status:remove", actor: "player", status, before: [1, 200, 3, 4][i], after: 0,
    })),
  ]);
  assert.ok(!trace.some(r => r.event === "status:decay"));
});

test("empty cleanse resolves once without removals", () => {
  assert.deepEqual(play(20, cleanse).record().trace.filter(r => r.event.startsWith("status:") || r.event === "effect:resolve"),
    [{ turn: 1, event: "effect:resolve", source: "c07", target: "player", effect: "cleanse" }]);
});

const refresh = { type: "hand_refresh", id: "refresh" } as const;
for (const size of [10, 9, 5, 1, 0]) test("refresh preserves zones and shuffle boundary for deck " + size, () => {
  const engine = createEngine(battle);
  assert.equal(engine.dispatch(refresh), false);
  assert.ok(engine.dispatch({ ...start, deck: start.deck.slice(0, size) }));
  const before = engine.snapshot()!;
  const offset = engine.record().trace.length;
  assert.ok(engine.dispatch(refresh));
  const after = engine.snapshot()!;
  const n = Math.min(size, 5);
  const mix = size - n < n;
  const expected = structuredClone(before);
  const { draw, hand } = expected.zones;
  if (mix) shuffle(hand, expected.streams);
  expected.zones = { ...expected.zones, hand: [...draw, ...hand].slice(0, n),
    draw: mix ? hand.slice(n - draw.length) : draw.slice(n), discard: mix ? [] : hand };
  expected.handRefreshRemaining = 2;
  assert.deepEqual(after, expected);
  assert.deepEqual(Object.values(after.zones).flat().sort(), before.deck.map(c => c.id).sort());
  assert.notEqual(stateHash(after), stateHash({ ...after, handRefreshRemaining: 3 }));
  const record = engine.record();
  const rows = record.trace.slice(offset);
  assert.equal(rows.filter(r => r.event === "zone:shuffle").length, Number(mix));
  assert.deepEqual(rows.at(-1), { turn: 1, event: "hand:refresh", discarded: n, drawn: n, shuffled: Number(mix) });
  assert.equal(before.handRefreshRemaining, 3);
  assert.equal(engine.dispatch(refresh), false);
  assert.deepEqual(engine.record(), record);
  for (const remaining of [1, 0]) {
    assert.ok(engine.dispatch({ ...refresh, id: "draw" + remaining }));
    const state = engine.snapshot()!;
    assert.equal(state.handRefreshRemaining, remaining);
    assert.deepEqual(Object.values(state.zones).flat().sort(), before.deck.map(c => c.id).sort());
    assert.equal(state.zones.hand.length, n);
    assert.equal(state.energy, before.energy);
    assert.equal(state.turn, 1);
    assert.deepEqual(state.enemies, before.enemies);
    assert.deepEqual(state.streams.intent, before.streams.intent);
  }
  const exhausted = engine.record(), snapshot = engine.snapshot();
  const fourth = { ...refresh, id: "later" };
  assert.equal(engine.dispatch(fourth), false);
  assert.deepEqual(engine.record(), exhausted);
  assert.deepEqual(engine.snapshot(), snapshot);
  assert.ok(engine.dispatch({ type: "end_turn", id: "end" }));
  assert.equal(engine.snapshot()?.handRefreshRemaining, 3);
  assert.ok(engine.dispatch(fourth));
  assert.equal(engine.snapshot()?.handRefreshRemaining, 2);
  assert.ok(engine.dispatch({ type: "end_turn", id: "end2" }));
  assert.equal(engine.snapshot()?.handRefreshRemaining, 3);
  for (const id of ["a", "b", "c"]) assert.ok(engine.dispatch({ ...refresh, id }));
  assert.equal(engine.dispatch({ ...refresh, id: "d" }), false);
});

test("refresh after spending energy mixes prior discards but leaves exhaust alone", () => {
  const pulse = { ...battle.cards[0]!, cost: 1 };
  const engine = createEngine({ ...battle, cards: [pulse, { ...pulse, id: "once", exhaust: true }] });
  const deck = start.deck.slice(0, 6);
  deck[0] = { ...deck[0]!, card: "once" };
  assert.ok(engine.dispatch({ ...start, deck }));
  const hand = engine.snapshot()!.zones.hand;
  assert.ok(hand.includes("c01"));
  const other = hand.find(id => id !== "c01")!;
  for (const card of ["c01", other]) {
    assert.ok(engine.dispatch({ type: "play_card", id: card, card, target: "unitA" }));
  }
  const before = engine.snapshot()!;
  assert.equal(before.energy, 1);
  const pool = [other, ...before.zones.hand];
  shuffle(pool, before.streams);
  assert.ok(engine.dispatch(refresh));
  assert.deepEqual(engine.snapshot(), { ...before, handRefreshRemaining: 2, zones: {
    hand: [...before.zones.draw, ...pool.slice(0, 2)], draw: pool.slice(2), discard: [], exhaust: ["c01"], resolving: [],
  } });
});

const config = structuredClone(campaign);
config.rewardPool.push("z", "b", "x", "a");
for (const id of config.rewardPool.slice(3)) config.cards.push({ ...config.cards[0]!, id });
const reroll = { type: "reward_reroll", id: "reroll" } as const;
type Game = ReturnType<typeof createRun>;
function reject(run: Game, command: RunCommand) {
  const state = run.snapshot(), record = run.record();
  assert.equal(run.dispatch(command), false);
  assert.deepEqual(run.snapshot(), state);
  assert.deepEqual(run.record(), record);
}
function win(run: Game, id: string) {
  const card = run.snapshot()!.battle!.zones.hand[0]!;
  assert.ok(run.dispatch({ type: "play_card", id, card, target: "unitA" }));
}
function roundTrip(run: Game) {
  const entries = new Map<string, string>();
  const store = { getItem: (k: string) => entries.get(k) ?? null, setItem: (k: string, v: string) => entries.set(k, v) };
  save(config, store, run, "now");
  const data = JSON.parse(entries.get(saveKey)!);
  assert.equal(data.schemaVersion, 1);
  assert.deepEqual(Object.keys(data.payload).sort(), ["commands", "contentVersion", "deck", "finalHash", "rngVersion"]);
  const restored = load(config, store)!;
  assert.deepEqual(restored.record(), run.record());
  assert.deepEqual(restored.snapshot(), run.snapshot());
  return restored;
}

test("campaign carries maxHp through damage and healing", () => {
  const c = structuredClone(campaign);
  c.cards[0]!.effects.unshift(heal(6));
  const run = createRun(c);
  assert.ok(run.dispatch(startCommand(c, 11, "start")));
  assert.ok(run.dispatch({ type: "map_select", node: "N1", id: "go" }));
  assert.ok(run.dispatch({ type: "end_turn", id: "hit" }));
  assert.ok(run.snapshot()!.hp < c.maxHp);
  win(run, "finish");
  assert.equal(run.snapshot()?.hp, c.maxHp);
});

test("reroll rejects insufficient remaining pool without consumption", () => {
  const c = { ...config, rewardPool: config.rewardPool.slice(0, 5) };
  const run = createRun(c);
  assert.ok(run.dispatch(startCommand(c, 11, "start")));
  assert.ok(run.dispatch({ type: "map_select", node: "N1", id: "go" }));
  win(run, "win");
  assert.equal(run.snapshot()?.screen, "reward");
  reject(run, reroll);
});

test("reroll and refresh replay, undo and reset at their respective boundaries", () => {
  const run = createRun(config);
  assert.ok(run.dispatch(startCommand(config, 11, "start")));
  reject(run, reroll);
  reject(run, refresh);
  assert.ok(run.dispatch({ type: "map_select", node: "N1", id: "go" }));
  reject(run, reroll);
  assert.ok(run.dispatch(refresh));
  assert.deepEqual(run.record().trace.filter(r => r["id"] === refresh.id),
    [{ turn: 1, event: "command:accepted", ...refresh }]);
  const partial = roundTrip(run).snapshot();
  assert.equal(partial?.battle?.handRefreshRemaining, 2);
  assert.ok(run.dispatch({ ...refresh, id: "second" }));
  assert.ok(run.dispatch({ ...refresh, id: "third" }));
  reject(roundTrip(run), { ...refresh, id: "fourth" });
  assert.ok(run.dispatch({ type: "end_turn", id: "end" }));
  assert.equal(roundTrip(run).snapshot()?.battle?.handRefreshRemaining, 3);
  const replay = createRun(config);
  const commands = run.record().commands;
  for (const cmd of commands.slice(0, -3)) assert.ok(replay.dispatch(cmd));
  assert.deepEqual(replay.snapshot(), partial);
  for (const cmd of commands.slice(-3)) assert.ok(replay.dispatch(cmd));
  assert.deepEqual(replay.record(), run.record());
  assert.ok(run.dispatch({ ...refresh, id: "turn2" }));
  win(run, "win");
  reject(run, { ...refresh, id: "outside" });
  reject(run, { ...reroll, id: "go" });
  const before = roundTrip(run).snapshot()!;
  assert.equal(before.rewardRerollUsed, false);
  const streams = run.record().streams;
  const pool = config.rewardPool.filter(id => !before.options.includes(id));
  const options = Array.from({ length: 3 }, () => pool.splice(Math.floor(next(streams.reward) * pool.length), 1)[0]);
  assert.ok(run.dispatch(reroll));
  const record = run.record();
  assert.deepEqual(run.snapshot(), { ...before, options, streams, rewardRerollUsed: true });
  assert.deepEqual(record.trace.slice(-2), [
    { turn: 0, event: "command:accepted", ...reroll },
    { turn: 0, event: "reward:reroll", options: JSON.stringify(options), draws: 6 },
  ]);
  reject(roundTrip(run), { ...reroll, id: "again" });
  reject(run, { type: "reward_pick", id: "stale", card: before.options[0]! });
  const undo = createRun(config);
  for (const cmd of record.commands.slice(0, -1)) assert.ok(undo.dispatch(cmd));
  assert.deepEqual(undo.snapshot(), before);
  assert.ok(undo.dispatch(reroll));
  assert.deepEqual(undo.record(), record);
  assert.ok(run.dispatch({ type: "reward_pick", id: "pick", card: options[0]! }));
  assert.ok(run.dispatch({ type: "map_select", node: "N2", id: "next" }));
  assert.equal(run.snapshot()?.battle?.handRefreshRemaining, 3);
  assert.ok(run.dispatch({ ...refresh, id: "again" }));
  win(run, "win2");
  assert.equal(run.snapshot()?.screen, "reward");
  reject(run, { ...reroll, id: "again2" });
});
